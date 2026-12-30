// netlify/functions/_utils/ad-free.cjs
// Shared logic for the ₦1,000 / 30-day ad-free add-on.
// businesses.ad_free_until is kept in sync with ad_free_orders (history = source of truth).
const { createClient } = require('@supabase/supabase-js');

const AD_FREE_PRICE_KOBO = 100000; // ₦1,000
const AD_FREE_DURATION_DAYS = 30;

let _sb = null;
function getSupabase() {
  if (!_sb) {
    _sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
  }
  return _sb;
}

/**
 * Fulfil a paid/offline/comp ad-free order for a business.
 * Used by admin grants (no Paystack ref), ad-free-verify, and the Paystack webhook.
 *
 * @param {object} sb          Supabase service-role client
 * @param {object} opts
 * @param {string} opts.slug   Business slug
 * @param {string} opts.status 'paid' | 'offline' | 'comp'
 * @param {string} [opts.method] 'paystack' | 'offline' | 'comp'
 * @param {number} [opts.durationDays]
 * @param {string} [opts.reference] Paystack reference (for idempotency)
 * @param {string} [opts.grantedBy]
 * @param {string} [opts.note]
 * @param {number} [opts.amountKobo]
 */
async function grantAdFree(sb, opts) {
  const {
    slug,
    status = 'comp',
    method = status === 'paid' ? 'paystack' : status,
    durationDays = AD_FREE_DURATION_DAYS,
    reference = null,
    grantedBy = null,
    note = null,
    amountKobo = 0,
  } = opts || {};

  if (!slug) throw new Error('Business slug is required');

  const { data: biz, error: bizErr } = await sb
    .from('businesses')
    .select('id, slug, name, ad_free_until')
    .eq('slug', slug)
    .maybeSingle();
  if (bizErr) throw new Error(bizErr.message);
  if (!biz) throw new Error('Business not found');

  const { data: until, error: rpcErr } = await sb.rpc('grant_ad_free', {
    p_slug: slug,
    p_days: durationDays,
  });
  if (rpcErr) throw new Error(rpcErr.message);

  const nowIso = new Date().toISOString();
  const orderRow = {
    business_id: biz.id,
    business_slug: slug,
    product: 'ad_free',
    status,
    amount_kobo: amountKobo,
    duration_days: durationDays,
    payment_method: method,
    starts_at: nowIso,
    ends_at: until,
    granted_by: grantedBy,
    note,
    processed_at: nowIso,
    updated_at: nowIso,
  };
  if (reference) orderRow.paystack_reference = reference;

  // The RPC above is the actual grant; mirroring the result onto the order
  // row is bookkeeping. Keep it best-effort: if this write fails the business
  // has still been extended, and the caller must not treat it as un-granted
  // (retrying would extend the window twice).
  let order = null;
  let orderError = null;
  try {
    if (reference) {
      const { data, error } = await sb
        .from('ad_free_orders')
        .update(orderRow)
        .eq('paystack_reference', reference)
        .select()
        .maybeSingle();
      if (error) throw new Error(error.message);
      order = data;
    }
    if (!order) {
      const { data, error } = await sb.from('ad_free_orders').insert(orderRow).select().single();
      if (error) throw new Error(error.message);
      order = data;
    }
  } catch (err) {
    orderError = err.message;
    console.error('grantAdFree: order history sync failed:', orderError);
  }

  return { ok: true, order, until, ad_free_until: until, business: biz, orderError };
}

/**
 * Fulfil a Paystack payment for the ad-free add-on. Idempotent on the reference.
 * Verifies amount + metadata binding before granting anything.
 */
async function fulfillAdFreePayment(sb, { reference, amountKobo, metadata, source = 'webhook' }) {
  if (!reference) return { ok: false, error: 'Missing payment reference' };
  const meta = metadata && typeof metadata === 'object' ? metadata : {};

  if (meta.purpose !== 'ad_free_addon') {
    return { ok: false, error: 'Payment is not an ad-free purchase' };
  }

  const { data: order, error: orderErr } = await sb
    .from('ad_free_orders')
    .select('*')
    .eq('paystack_reference', reference)
    .maybeSingle();
  if (orderErr) return { ok: false, error: orderErr.message };
  if (!order) return { ok: false, error: 'No matching ad-free order found' };

  if (['paid', 'offline', 'comp'].includes(order.status)) {
    return { ok: true, duplicate: true, until: order.ends_at, slug: order.business_slug };
  }

  const expectedAmount = order.amount_kobo;
  if (Number(amountKobo) !== Number(expectedAmount)) {
    await sb
      .from('ad_free_orders')
      .update({ status: 'failed', note: `Amount mismatch: expected ${expectedAmount}, got ${amountKobo} (${source})`, updated_at: new Date().toISOString() })
      .eq('id', order.id);
    return { ok: false, error: 'Payment amount does not match the ad-free price' };
  }

  if (meta.slug && order.business_slug && String(meta.slug) !== String(order.business_slug)) {
    await sb
      .from('ad_free_orders')
      .update({ status: 'failed', note: `Business mismatch in metadata (${source})`, updated_at: new Date().toISOString() })
      .eq('id', order.id);
    return { ok: false, error: 'Payment metadata does not match this order' };
  }

  // Atomically claim the order before granting. The webhook and the
  // browser-return verify endpoint can race for the same reference; only the
  // caller that flips pending/failed → paid extends the ad-free window.
  const claimIso = new Date().toISOString();
  const { data: claimed, error: claimErr } = await sb
    .from('ad_free_orders')
    .update({ status: 'paid', payment_method: 'paystack', processed_at: claimIso, updated_at: claimIso })
    .eq('id', order.id)
    .in('status', ['pending', 'failed'])
    .select('id');
  if (claimErr) return { ok: false, error: claimErr.message };

  if (!claimed || claimed.length === 0) {
    // Another delivery won the race. Return the resulting window without
    // granting again (the winner may still be finishing the RPC, so fall
    // back to the business row if the order row has not been stamped yet).
    const { data: fresh } = await sb
      .from('ad_free_orders')
      .select('status, ends_at, business_slug')
      .eq('id', order.id)
      .maybeSingle();
    if (fresh && ['paid', 'offline', 'comp'].includes(fresh.status)) {
      let until = fresh.ends_at || null;
      if (!until) {
        const { data: biz } = await sb
          .from('businesses')
          .select('ad_free_until')
          .eq('slug', order.business_slug)
          .maybeSingle();
        until = biz?.ad_free_until || null;
      }
      return { ok: true, duplicate: true, until, slug: fresh.business_slug || order.business_slug };
    }
    return { ok: false, error: 'Ad-free order is not in a payable state' };
  }

  try {
    const result = await grantAdFree(sb, {
      slug: order.business_slug,
      status: 'paid',
      method: 'paystack',
      durationDays: order.duration_days,
      reference,
      amountKobo: Number(amountKobo) || 0,
      note: `Paystack ${source}`,
    });
    return { ok: true, until: result.until, slug: order.business_slug };
  } catch (err) {
    // grantAdFree threw before extending the business (the RPC failed), so it
    // is safe to release the claim and let a retry (webhook or verify) try again.
    await sb
      .from('ad_free_orders')
      .update({
        status: 'failed',
        note: `Fulfilment failed after payment claim: ${String(err.message || err).slice(0, 300)}`,
        updated_at: new Date().toISOString(),
      })
      .eq('id', order.id);
    return { ok: false, error: err.message };
  }
}

module.exports = {
  AD_FREE_PRICE_KOBO,
  AD_FREE_DURATION_DAYS,
  getSupabase,
  grantAdFree,
  fulfillAdFreePayment,
};