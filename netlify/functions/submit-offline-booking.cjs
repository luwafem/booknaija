// netlify/functions/submit-offline-booking.cjs
const { createClient } = require('@supabase/supabase-js');
const xss = require('xss');
const { validateCsrf } = require('./_utils/csrf');
const { computeTotal, resolveOrderType, toPricingItems, PricingError } = require('./_utils/catalog-pricing');

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

const ALLOWED_ORDER_TYPES = ['service', 'product', 'food', 'car_rental', 'car_viewing'];
const MAX_METADATA_BYTES = 100000;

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

function optionalText(value, maxLength) {
  if (value === undefined || value === null) return '';
  const s = String(value).trim();
  if (s.length > maxLength) return null;
  return s;
}

function isHttpsUrl(value) {
  if (typeof value !== 'string' || value.length > 2000) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:';
  } catch {
    return false;
  }
}

exports.handler = async function (event) {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: JSON.stringify({ error: 'Method Not Allowed' }) };
  }

  try {
    // ─── CSRF PROTECTION (always required) ───
    if (!validateCsrf(event)) {
      return {
        statusCode: 403,
        body: JSON.stringify({ error: 'Invalid security token. Please refresh and try again.' }),
      };
    }

    if (!event.body) {
      return { statusCode: 400, body: JSON.stringify({ error: 'Missing request body' }) };
    }

    const d = JSON.parse(event.body);
    // ─── SANITISE ALL INPUT ───
    const sanitized = sanitizeDeep(d);

    const {
      slug,
      name,
      email,
      phone,
      address,
      date,
      time,
      amount,
      proofImageUrl,
      type,
      items,
      summary,
    } = sanitized;

    if (typeof slug !== 'string' || !/^[a-z0-9][a-z0-9-]{0,58}[a-z0-9]$/.test(slug)) {
      return { statusCode: 400, body: JSON.stringify({ error: 'Invalid business slug' }) };
    }

    const cleanName = optionalText(name, 120);
    const cleanEmail = optionalText(email, 254);
    const cleanPhone = optionalText(phone, 40);
    const cleanAddress = optionalText(address, 500);
    const cleanDate = optionalText(date, 40);
    const cleanTime = optionalText(time, 40);
    const cleanSummary = optionalText(summary, 500);

    if (!cleanName || !cleanEmail || !cleanPhone) {
      return { statusCode: 400, body: JSON.stringify({ error: 'Name, email and phone are required' }) };
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return { statusCode: 400, body: JSON.stringify({ error: 'Invalid email address' }) };
    }
    if (
      cleanAddress === null ||
      cleanDate === null ||
      cleanTime === null ||
      cleanSummary === null
    ) {
      return { statusCode: 400, body: JSON.stringify({ error: 'One or more fields are too long' }) };
    }
    if (!ALLOWED_ORDER_TYPES.includes(type)) {
      return { statusCode: 400, body: JSON.stringify({ error: 'Invalid order type' }) };
    }
    if (!isHttpsUrl(proofImageUrl)) {
      return { statusCode: 400, body: JSON.stringify({ error: 'Invalid payment proof image' }) };
    }
    if (!items || typeof items !== 'object' || Array.isArray(items)) {
      return { statusCode: 400, body: JSON.stringify({ error: 'Invalid order items' }) };
    }
    if (Buffer.byteLength(JSON.stringify(items), 'utf8') > MAX_METADATA_BYTES) {
      return { statusCode: 400, body: JSON.stringify({ error: 'Order is too large' }) };
    }

    const clientAmountNumber = Number(amount);
    if (!Number.isFinite(clientAmountNumber) || clientAmountNumber < 0) {
      return { statusCode: 400, body: JSON.stringify({ error: 'Invalid amount' }) };
    }

    // ─── VERIFY BUSINESS ───
    const { data: biz, error: bizErr } = await supabase
      .from('businesses')
      .select('id, active')
      .eq('slug', slug)
      .single();

    if (bizErr || !biz || biz.active !== true) {
      return { statusCode: 404, body: JSON.stringify({ error: 'Business not found' }) };
    }

    // ─── RECOMPUTE TOTAL + ORDER TYPE SERVER-SIDE ───
    let serverTotal = 0;
    let serverType = null;
    try {
      const pricingItems = toPricingItems(items);
      serverTotal = await computeTotal(supabase, slug, pricingItems);
      serverType = await resolveOrderType(supabase, slug, pricingItems);
    } catch (err) {
      console.error('Offline price computation error:', err.message);
      const message = err instanceof PricingError ? err.message : 'Invalid items in cart';
      return { statusCode: 400, body: JSON.stringify({ error: message }) };
    }

    if (!serverType || serverType !== type) {
      return { statusCode: 400, body: JSON.stringify({ error: 'Order type does not match the selected items' }) };
    }

    if (Math.abs(clientAmountNumber - serverTotal) > 1) {
      console.warn(`Offline price mismatch for ${slug}: client ${clientAmountNumber}, server ${serverTotal}`);
      return {
        statusCode: 400,
        body: JSON.stringify({
          error: 'Price validation failed. Please refresh and try again.',
          server_total: serverTotal,
        }),
      };
    }

    const { data, error } = await supabase
      .from('offline_bookings')
      .insert({
        business_slug: slug,
        customer_name: cleanName,
        customer_email: cleanEmail,
        customer_phone: cleanPhone,
        customer_address: cleanAddress || null,
        booking_date: cleanDate || null,
        booking_time: cleanTime || null,
        order_type: serverType,
        order_summary: cleanSummary || null,
        order_metadata: items,
        amount: Math.round(serverTotal),
        proof_image_url: proofImageUrl,
        status: 'pending',
      })
      .select()
      .single();

    if (error) {
      console.error('Error saving offline booking:', error);
      return { statusCode: 500, body: JSON.stringify({ error: 'Could not save booking. Please try again.' }) };
    }

    return {
      statusCode: 200,
      body: JSON.stringify({
        success: true,
        bookingId: data.id,
        amount: Math.round(serverTotal),
        message: 'Booking submitted for verification.',
      }),
    };
  } catch (err) {
    console.error('Error in submit-offline-booking:', err.message);
    return { statusCode: 500, body: JSON.stringify({ error: 'Internal Server Error' }) };
  }
};
