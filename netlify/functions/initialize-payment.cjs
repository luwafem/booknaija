// netlify/functions/initialize-payment.cjs
const { createClient } = require('@supabase/supabase-js');
const xss = require('xss');
const cookie = require('cookie');
const jwt = require('jsonwebtoken');
const { computeTotal, resolveOrderType, PricingError } = require('./_utils/catalog-pricing');

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

// ─── SANITISATION HELPER ───
function sanitizeDeep(input) {
  if (typeof input === 'string') {
    return xss(input, {
      whiteList: [],
      stripIgnoreTag: true,
      stripIgnoreTagBody: ['script', 'style'],
    });
  }
  if (Array.isArray(input)) {
    return input.map(sanitizeDeep);
  }
  if (input && typeof input === 'object') {
    const result = {};
    for (const [key, value] of Object.entries(input)) {
      result[key] = sanitizeDeep(value);
    }
    return result;
  }
  return input;
}

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: JSON.stringify({ error: 'Method Not Allowed' }) };
  }

  try {
    if (!event.body) {
      return { statusCode: 400, body: JSON.stringify({ error: 'Missing request body' }) };
    }

    const parsedBody = JSON.parse(event.body);
    const sanitized = sanitizeDeep(parsedBody);

    // 👈 FIXED: `subaccountCode` removed from destructuring.
    // We NEVER trust a client-supplied subaccount - it would let anyone
    // redirect a payment to an arbitrary Paystack subaccount.
    const {
      slug,
      items,
      amount: clientAmount,
      name, email, phone,
      date, time, address,
      calendarId,
      referredBy,
      callback_url,
    } = sanitized;

    const secretKey = process.env.PAYSTACK_SECRET_KEY;
    if (!secretKey) {
      console.error('❌ PAYSTACK_SECRET_KEY is missing');
      return { statusCode: 500, body: JSON.stringify({ error: 'Payment not configured on server.' }) };
    }

    if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
      return { statusCode: 400, body: JSON.stringify({ error: 'A valid email is required.' }) };
    }

    if (typeof slug !== 'string' || !slug.trim()) {
      return { statusCode: 400, body: JSON.stringify({ error: 'Missing business slug.' }) };
    }

    // ─── DETECT SIGNUP: no items or empty items ───
    // A non-object `items` (array, string, number) is never a signup.
    const isSignup =
      items === undefined ||
      items === null ||
      (typeof items === 'object' && !Array.isArray(items) && Object.keys(items).length === 0);

    // ─── CONDITIONAL JWT AUTH (SKIP FOR SIGNUP) ───
    if (!isSignup) {
      const cookies = cookie.parse(event.headers.cookie || '');
      const token = cookies.dashboard_token;

      if (token) {
        const JWT_SECRET = process.env.JWT_SECRET;
        if (!JWT_SECRET) {
          console.error('JWT_SECRET not set in environment');
          return {
            statusCode: 500,
            body: JSON.stringify({ error: 'Server misconfiguration.' }),
          };
        }

        let decoded;
        try {
          decoded = jwt.verify(token, JWT_SECRET);
        } catch (err) {
          console.warn('JWT verification failed:', err.message);
          return {
            statusCode: 401,
            body: JSON.stringify({ error: 'Invalid or expired session. Please log in again.' }),
          };
        }

        if (decoded.slug !== slug) {
          console.warn(`JWT slug mismatch: ${decoded.slug} vs ${slug}`);
          return {
            statusCode: 403,
            body: JSON.stringify({ error: 'Forbidden: You do not have permission to initiate payment for this business.' }),
          };
        }
      }
    }

    let finalAmountKobo = 0;
    // Canonical order type. Signups are labelled 'signup'; bookings are derived
    // from the cart + catalogue below, never from the client's `type` field.
    let resolvedType = isSignup ? 'signup' : 'booking';

    const clientAmountNumber = Number(clientAmount);

    if (isSignup) {
      // Signup flow – amount must be ₦2,500 (250,000 kobo)
      if (typeof slug !== 'string' || !/^[a-z0-9][a-z0-9-]{0,58}[a-z0-9]$/.test(slug)) {
        return { statusCode: 400, body: JSON.stringify({ error: 'Invalid business slug.' }) };
      }
      const expectedAmount = 2500;
      if (!Number.isFinite(clientAmountNumber) || Math.abs(clientAmountNumber - expectedAmount) > 0.01) {
        console.warn(`Signup amount mismatch: client ${clientAmount}, expected ${expectedAmount}`);
        return {
          statusCode: 400,
          body: JSON.stringify({ error: 'Invalid amount for signup. Please refresh and try again.' }),
        };
      }
      finalAmountKobo = expectedAmount * 100;
    } else {
      // ─── BOOKING / PRODUCT FLOW – server-side price computation ───
      if (!Number.isFinite(clientAmountNumber) || clientAmountNumber < 0) {
        return { statusCode: 400, body: JSON.stringify({ error: 'Invalid amount.' }) };
      }

      let serverTotal = 0;
      try {
        serverTotal = await computeTotal(supabase, slug, items);
        resolvedType = await resolveOrderType(supabase, slug, items);
      } catch (err) {
        console.error('Price computation error:', err.message);
        const message = err instanceof PricingError ? err.message : 'Invalid items in cart';
        return { statusCode: 400, body: JSON.stringify({ error: message }) };
      }
      if (!resolvedType) {
        return { statusCode: 400, body: JSON.stringify({ error: 'Invalid items in cart' }) };
      }

      const clientTotalKobo = Math.round(clientAmountNumber * 100);
      const serverTotalKobo = Math.round(serverTotal * 100);

      if (!Number.isFinite(clientTotalKobo) || !Number.isFinite(serverTotalKobo) || Math.abs(clientTotalKobo - serverTotalKobo) > 1) {
        console.warn(`Price mismatch: client ${clientTotalKobo}, server ${serverTotalKobo}`);
        return {
          statusCode: 400,
          body: JSON.stringify({
            error: 'Price validation failed. Please refresh and try again.',
            server_total: serverTotal,
          }),
        };
      }
      finalAmountKobo = serverTotalKobo;
    }

    // ─── SUBACCOUNT ROUTING ─────────────────────────────────────────
    // 👈 FIXED: This is the critical block. Rules:
    //
    //   • Signup WITH affiliate ID  → route to the affiliate's subaccount
    //                                 (60/40 split - affiliate gets ₦1,500,
    //                                 platform keeps ₦1,000)
    //   • Signup WITHOUT affiliate  → platform account only (no split)
    //   • Booking / product / food / car (any) → route to the BUSINESS's
    //                                 subaccount (95/5 split - business
    //                                 keeps 95%, platform takes 5%)
    //
    // Never trust the client to supply a subaccount. Look it up server-side.
    // ────────────────────────────────────────────────────────────────
    let finalSubaccountCode = null;

    if (isSignup) {
      if (referredBy && referredBy.startsWith('aff_')) {
        console.log(`Signup with affiliate ${referredBy} - looking up subaccount...`);
        const { data: affiliate, error: affErr } = await supabase
          .from('affiliates')
          .select('subaccount_code')
          .eq('id', referredBy)
          .single();

        if (affErr) {
          console.error('Error fetching affiliate:', affErr.message);
        } else if (affiliate && affiliate.subaccount_code) {
          finalSubaccountCode = affiliate.subaccount_code;
          console.log(`✅ Signup split → affiliate subaccount ${finalSubaccountCode}`);
        } else {
          console.warn(`⚠️ Affiliate ${referredBy} has no subaccount_code - signup falls back to platform account.`);
        }
      }
      // No affiliate → no subaccount. Platform takes 100% of signup fee.
    } else {
      // Booking flow - always route to the business's own subaccount.
      const { data: bizRow, error: bizErr } = await supabase
        .from('businesses')
        .select('subaccount_code')
        .eq('slug', slug)
        .single();

      if (bizErr || !bizRow) {
        console.error(`Failed to load business "${slug}" for subaccount routing:`, bizErr?.message);
        return { statusCode: 400, body: JSON.stringify({ error: 'Business not found.' }) };
      }

      if (!bizRow.subaccount_code || !bizRow.subaccount_code.startsWith('ACCT_')) {
        console.error(
          `Business "${slug}" has no valid subaccount_code (got: ${bizRow.subaccount_code}). Cannot route booking payment.`
        );
        return {
          statusCode: 400,
          body: JSON.stringify({
            error: 'This business is not yet set up to receive payments. Please contact the business owner.',
          }),
        };
      }

      finalSubaccountCode = bizRow.subaccount_code;
      console.log(`✅ Booking → business subaccount ${finalSubaccountCode}`);
    }

    // ─── BUILD CALLBACK URL ───
    const baseUrl = process.env.SITE_URL || process.env.URL || 'https://five9.com.ng';
    const cleanBaseUrl = baseUrl.replace(/\/$/, '');
    let baseOrigin = 'https://five9.com.ng';
    try {
      baseOrigin = new URL(cleanBaseUrl).origin;
    } catch {
      // keep default origin
    }

    // Only accept a client callback that stays on our own origin. Anything
    // else (open redirect / phishing via Paystack's return page) is ignored.
    let safeCallback = null;
    if (typeof callback_url === 'string' && callback_url.trim()) {
      try {
        const parsedCallback = new URL(callback_url);
        if (parsedCallback.origin === baseOrigin && (parsedCallback.protocol === 'https:' || parsedCallback.protocol === 'http:')) {
          safeCallback = parsedCallback.toString();
        }
      } catch {
        // ignore malformed URL and fall back to the default callback
      }
    }

    let callbackUrl;
    if (safeCallback) {
      callbackUrl = safeCallback;
    } else if (isSignup) {
      callbackUrl = `${cleanBaseUrl}/onboarding?slug=${slug}`;
    } else {
      callbackUrl = `${cleanBaseUrl}/book/${slug}`;
    }

    // ─── PAYLOAD ───
    const payload = {
      email,
      amount: finalAmountKobo,
      currency: 'NGN',
      callback_url: callbackUrl,
      metadata: {
        slug,
        serviceId: items?.service?.id || null,
        serviceName: resolvedType === 'signup' ? 'signup' : resolvedType,
        date,
        time,
        customerName: name,
        customerPhone: phone,
        calendarId,
        type: resolvedType,
        address: address || 'N/A',
        subaccountCode: finalSubaccountCode || null,
        referredBy: referredBy || null,
        isSignup: isSignup,
        affiliateCommissionMonth: isSignup && referredBy ? 0 : null,
        payment_type: resolvedType,
      },
    };

    if (finalSubaccountCode) {
      payload.subaccount = finalSubaccountCode;
      // `bearer: 'subaccount'` means the subaccount pays Paystack's transaction
      // fee (1.5% + ₦100 cap). Standard practice - the business bears the cost
      // of its own payment processing.
      payload.bearer = 'subaccount';
    }

    console.log('Sending to Paystack (sanitised):', JSON.stringify(payload));

    const res = await fetch('https://api.paystack.co/transaction/initialize', {
      method: 'POST',
      headers: { Authorization: `Bearer ${secretKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    const data = await res.json();
    console.log('Paystack Response:', JSON.stringify(data));

    if (!data.status) {
      console.error('Paystack Error:', data.message);
      return { statusCode: 400, body: JSON.stringify({ error: data.message || 'Paystack initialization failed.' }) };
    }

    return {
      statusCode: 200,
      body: JSON.stringify({
        authorization_url: data.data.authorization_url,
        reference: data.data.reference,
      }),
    };
  } catch (err) {
    console.error('🔥 Function Crash:', err.message);
    return { statusCode: 500, body: JSON.stringify({ error: 'Internal Server Error' }) };
  }
};