// netlify/functions/ad-free-verify.cjs
// POST /api/ad-free-verify  { reference, slug }
// Auth: dashboard_token cookie (slug-bound) + CSRF.
// Verifies the Paystack transaction server-side (amount + metadata) and grants
// the 30-day ad-free window. Idempotent with the Paystack webhook.
const cookie = require('cookie');
const jwt = require('jsonwebtoken');
const { createClient } = require('@supabase/supabase-js');
const { validateCsrf } = require('./_utils/csrf.cjs');
const { fulfillAdFreePayment } = require('./_utils/ad-free.cjs');

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);

function reply(statusCode, body) {
  return {
    statusCode,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    body: JSON.stringify(body),
  };
}

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return reply(405, { error: 'Method not allowed' });

  try {
    if (!validateCsrf(event)) {
      return reply(403, { error: 'Invalid security token. Please refresh and try again.' });
    }

    let payload;
    try {
      payload = JSON.parse(event.body || '{}');
    } catch (_) {
      return reply(400, { error: 'Invalid JSON payload' });
    }
    const slug = String(payload.slug || '').trim();
    const reference = String(payload.reference || '').trim();
    if (!slug || !reference) return reply(400, { error: 'Missing slug or reference' });
    if (!/^[A-Za-z0-9._=-]{6,100}$/.test(reference)) return reply(400, { error: 'Invalid payment reference' });

    const cookies = cookie.parse(event.headers.cookie || '');
    const token = cookies.dashboard_token;
    if (!token) return reply(401, { error: 'Unauthorized: No session token provided.' });

    const JWT_SECRET = process.env.JWT_SECRET;
    if (!JWT_SECRET) return reply(500, { error: 'Server misconfiguration.' });

    let decoded;
    try {
      decoded = jwt.verify(token, JWT_SECRET);
    } catch (_) {
      return reply(401, { error: 'Invalid or expired session. Please log in again.' });
    }
    if (decoded.slug !== slug) {
      return reply(403, { error: 'Forbidden: You do not have permission to manage this business.' });
    }

    const { data: order, error: orderErr } = await supabase
      .from('ad_free_orders')
      .select('id, business_id, business_slug, product, status, amount_kobo, duration_days, ends_at')
      .eq('paystack_reference', reference)
      .maybeSingle();
    if (orderErr) throw new Error(orderErr.message);
    if (!order || order.product !== 'ad_free' || order.business_slug !== slug) {
      return reply(404, { error: 'No matching ad-free order found for this business.' });
    }

    if (['paid', 'offline', 'comp'].includes(order.status)) {
      const { data: biz } = await supabase.from('businesses').select('ad_free_until').eq('slug', slug).maybeSingle();
      return reply(200, { success: true, already_processed: true, ad_free_until: biz?.ad_free_until || order.ends_at });
    }

    const secretKey = process.env.PAYSTACK_SECRET_KEY;
    if (!secretKey) return reply(500, { error: 'Payment not configured on server.' });

    const psRes = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
      headers: { Authorization: `Bearer ${secretKey}` },
    });
    const psBody = await psRes.json();
    if (!psRes.ok || !psBody.status || !psBody.data) {
      return reply(400, { error: 'Could not verify this payment with Paystack.' });
    }

    const tx = psBody.data;
    if (tx.status !== 'success') {
      if (tx.status === 'failed' || tx.status === 'abandoned') {
        await supabase.from('ad_free_orders').update({ status: 'failed', note: `Paystack status: ${tx.status}` }).eq('id', order.id);
      }
      return reply(400, { error: 'Payment was not successful.' });
    }

    const meta = tx.metadata && typeof tx.metadata === 'object' ? tx.metadata : {};
    if (meta.purpose !== 'ad_free_addon' || String(meta.slug || '') !== slug) {
      return reply(400, { error: 'Payment metadata does not match this ad-free order.' });
    }
    if (Number(tx.amount) !== Number(order.amount_kobo) || (tx.currency && tx.currency !== 'NGN')) {
      await supabase
        .from('ad_free_orders')
        .update({ status: 'failed', note: `Amount mismatch: expected ${order.amount_kobo}, got ${tx.amount} ${tx.currency || ''}` })
        .eq('id', order.id);
      return reply(400, { error: 'Payment amount does not match the ad-free price.' });
    }

    const result = await fulfillAdFreePayment(supabase, {
      reference,
      amountKobo: Number(tx.amount) || 0,
      metadata: meta,
      source: 'verify',
    });

    if (!result.ok) {
      return reply(400, { error: result.error || 'Unable to activate ad-free. Please contact support.' });
    }

    // Record the reference for revenue reporting only AFTER fulfilment so a
    // claimed revenue row can never block the webhook retry path. Duplicate is
    // fine because order.status is the source of truth for granting.
    const { error: claimErr } = await supabase.from('processed_webhooks').insert({
      reference,
      processed_at: new Date().toISOString(),
      amount: Number(tx.amount) || 0,
      source: 'verify',
      note: `Ad-free add-on for ${slug}`,
      currency: 'NGN',
    });
    if (claimErr && claimErr.code !== '23505') {
      console.error('ad-free-verify: processed_webhooks claim warning:', claimErr.message);
    }

    return reply(200, {
      success: true,
      already_processed: !!result.duplicate,
      ad_free_until: result.until,
      days: order.duration_days,
    });
  } catch (err) {
    console.error('ad-free-verify error:', err.message);
    return reply(500, { error: 'Unable to verify ad-free payment. Please try again.' });
  }
};
