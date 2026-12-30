// netlify/functions/ad-free-checkout.cjs
// POST /api/ad-free-checkout  { slug }
// Auth: dashboard_token cookie (JWT, slug-bound) + CSRF.
// Creates a pending ad_free_orders row and returns a Paystack authorization_url.
const crypto = require('crypto');
const cookie = require('cookie');
const jwt = require('jsonwebtoken');
const { createClient } = require('@supabase/supabase-js');
const { validateCsrf } = require('./_utils/csrf.cjs');
const { AD_FREE_PRICE_KOBO, AD_FREE_DURATION_DAYS } = require('./_utils/ad-free.cjs');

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
    if (!slug) return reply(400, { error: 'Missing slug' });

    // Dashboard session (separate from advertiser sessions; bound to this slug).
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

    const secretKey = process.env.PAYSTACK_SECRET_KEY;
    if (!secretKey) return reply(500, { error: 'Payment not configured on server.' });

    const { data: biz, error: bizErr } = await supabase
      .from('businesses')
      .select('id, slug, email, ad_free_until, active')
      .eq('slug', slug)
      .maybeSingle();
    if (bizErr) throw new Error(bizErr.message);
    if (!biz) return reply(404, { error: 'Business not found' });
    if (!biz.email) return reply(400, { error: 'Add an email address to your business profile first.' });

    const reference = `ADFREE-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;

    const { data: order, error: orderErr } = await supabase
      .from('ad_free_orders')
      .insert({
        business_id: biz.id,
        business_slug: slug,
        product: 'ad_free',
        status: 'pending',
        amount_kobo: AD_FREE_PRICE_KOBO,
        duration_days: AD_FREE_DURATION_DAYS,
        payment_method: 'paystack',
        paystack_reference: reference,
        note: 'Ad-free add-on checkout',
      })
      .select('id')
      .single();
    if (orderErr) throw new Error(orderErr.message);

    const baseUrl = (process.env.SITE_URL || process.env.URL || 'https://five9.com.ng').replace(/\/+$/, '');
    const callbackUrl = `${baseUrl}/dashboard/${encodeURIComponent(slug)}?adfree_ref=SUCCESS`;

    const psRes = await fetch('https://api.paystack.co/transaction/initialize', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secretKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email: biz.email,
        amount: AD_FREE_PRICE_KOBO,
        currency: 'NGN',
        reference,
        callback_url: callbackUrl,
        metadata: {
          purpose: 'ad_free_addon',
          payment_type: 'ad_free',
          slug,
          business_id: biz.id,
          order_id: order.id,
        },
      }),
    });
    const psData = await psRes.json();

    if (!psRes.ok || !psData.status) {
      await supabase
        .from('ad_free_orders')
        .update({ status: 'failed', note: `Paystack init failed: ${psData.message || psRes.status}` })
        .eq('id', order.id);
      return reply(400, { error: psData.message || 'Unable to start payment.' });
    }

    return reply(200, {
      authorization_url: psData.data.authorization_url,
      reference: psData.data.reference || reference,
      amount_kobo: AD_FREE_PRICE_KOBO,
      duration_days: AD_FREE_DURATION_DAYS,
    });
  } catch (err) {
    console.error('ad-free-checkout error:', err.message);
    return reply(500, { error: 'Unable to start ad-free checkout. Please try again.' });
  }
};
