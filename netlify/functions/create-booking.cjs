// netlify/functions/create-booking.cjs
const { google } = require('googleapis');
const xss = require('xss');
const { createClient } = require('@supabase/supabase-js');

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

// ─── SANITISATION HELPER ───
function sanitizeString(str) {
  if (typeof str !== 'string') return str;
  return xss(str, {
    whiteList: [],
    stripIgnoreTag: true,
    stripIgnoreTagBody: ['script', 'style'],
  });
}

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: JSON.stringify({ error: 'Method Not Allowed' }) };
  }

  try {
    const body = JSON.parse(event.body || '{}');
    const { slug, reference } = body;

    if (typeof slug !== 'string' || !/^[a-z0-9][a-z0-9-]{0,58}[a-z0-9]$/.test(slug)) {
      return { statusCode: 400, body: JSON.stringify({ error: 'Missing business slug' }) };
    }

    if (typeof reference !== 'string' || !/^[A-Za-z0-9._-]{4,100}$/.test(reference)) {
      console.error('❌ Missing or invalid reference');
      return { statusCode: 400, body: JSON.stringify({ error: 'Missing payment reference' }) };
    }

    const secretKey = process.env.PAYSTACK_SECRET_KEY;
    if (!secretKey) {
      console.error('❌ PAYSTACK_SECRET_KEY not set');
      return { statusCode: 400, body: JSON.stringify({ error: 'Payment not configured' }) };
    }

    // Resolve the calendar from our own record, never from the request body.
    const { data: biz, error: bizErr } = await supabase
      .from('businesses')
      .select('calendar_id')
      .eq('slug', slug)
      .single();

    if (bizErr || !biz) {
      return { statusCode: 400, body: JSON.stringify({ error: 'Business not found' }) };
    }

    console.log('🔑 Verifying reference:', reference);

    const verify = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
      headers: { Authorization: `Bearer ${secretKey}` },
    });

    const vd = await verify.json();
    console.log('💳 Paystack response:', JSON.stringify(vd));

    if (!vd.status) {
      console.error('❌ Paystack API error:', vd.message);
      return { statusCode: 400, body: JSON.stringify({ error: `Paystack error: ${vd.message}` }) };
    }

    if (vd.data.status !== 'success') {
      console.error('❌ Payment not successful:', vd.data.status);
      return { statusCode: 400, body: JSON.stringify({ error: `Payment status: ${vd.data.status}` }) };
    }

    // Paystack normally echoes metadata back as an object, but some older
    // transactions stored it as a JSON string.
    let m = vd.data.metadata || {};
    if (typeof m === 'string') {
      try { m = JSON.parse(m); } catch { m = {}; }
    }
    if (!m || typeof m !== 'object' || Array.isArray(m)) m = {};

    // A payment reference can only be used for the business it was created for,
    // and only for a booking (not a signup fee).
    if (!m.slug || m.slug !== slug) {
      console.warn(`❌ Reference ${reference} slug mismatch: metadata="${m.slug}", request="${slug}"`);
      return { statusCode: 403, body: JSON.stringify({ error: 'Payment does not match this business' }) };
    }
    if (m.isSignup) {
      return { statusCode: 400, body: JSON.stringify({ error: 'This payment is not a booking' }) };
    }

    const calendarId = biz.calendar_id;
    // Product, food and car-rental orders are fulfilled without an appointment
    // slot, so they do not carry a calendar date/time.
    const skipCalendar = m.type === 'product' || m.type === 'food' || m.type === 'car_rental';

    console.log('📦 Metadata:', JSON.stringify(m));

    if (!skipCalendar) {
      const date = m.date;
      const time = m.time;

      if (!date || !time) {
        console.error('❌ Missing date/time in metadata');
        return { statusCode: 400, body: JSON.stringify({ error: 'Missing booking date/time' }) };
      }

      if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
          typeof time !== 'string' || !/^\d{2}:\d{2}$/.test(time)) {
        return { statusCode: 400, body: JSON.stringify({ error: 'Invalid booking date/time' }) };
      }

      const [h, min] = time.split(':').map(Number);
      if (!Number.isInteger(h) || !Number.isInteger(min) || h > 23 || min > 59) {
        return { statusCode: 400, body: JSON.stringify({ error: 'Invalid booking time' }) };
      }
      const endMin = h * 60 + min + 60;
      const endTime = `${String(Math.floor(endMin / 60)).padStart(2, '0')}:${String(endMin % 60).padStart(2, '0')}`;

      const googleClientEmail = process.env.GOOGLE_CLIENT_EMAIL;
      let privateKey = process.env.GOOGLE_PRIVATE_KEY;

      if (privateKey) {
        privateKey = privateKey.replace(/^"|"$/g, '');
        privateKey = privateKey.replace(/\\n/g, '\n');

        if (!privateKey.includes('-----BEGIN PRIVATE KEY-----\n')) {
          privateKey = privateKey.replace('-----BEGIN PRIVATE KEY-----', '-----BEGIN PRIVATE KEY-----\n');
        }
        if (!privateKey.includes('\n-----END PRIVATE KEY-----')) {
          privateKey = privateKey.replace('-----END PRIVATE KEY-----', '\n-----END PRIVATE KEY-----');
        }
      }

      if (googleClientEmail && privateKey && calendarId) {
        try {
          const auth = new google.auth.GoogleAuth({
            credentials: { client_email: googleClientEmail, private_key: privateKey },
            scopes: ['https://www.googleapis.com/auth/calendar.events'],
          });

          const calendar = google.calendar({ version: 'v3', auth });

          // ─── SANITISE METADATA FIELDS ───
          const serviceName = sanitizeString(m.serviceName || m.serviceId || 'Booking');
          const customerName = sanitizeString(m.customerName || 'Client');
          const customerPhone = sanitizeString(m.customerPhone || '');

          await calendar.events.insert({
            calendarId,
            requestBody: {
              summary: `${serviceName} · ${customerName}`,
              description: `Phone: ${customerPhone}\nEmail: ${vd.data.customer.email}\nRef: ${reference}`,
              start: { dateTime: `${date}T${time}:00`, timeZone: 'Africa/Lagos' },
              end: { dateTime: `${date}T${endTime}:00`, timeZone: 'Africa/Lagos' },
              reminders: {
                useDefault: false,
                overrides: [
                  { method: 'popup', minutes: 60 },
                  { method: 'email', minutes: 60 },
                ],
              },
            },
          });
          console.log('📅 Calendar event created with 1hr reminder');
        } catch (calErr) {
          console.error('⚠️ Calendar error (non-fatal):', calErr.message);
        }
      }
    }

    // ─── SANITISE RESPONSE DATA ───
    const safeServiceName = sanitizeString(m.serviceName || m.serviceId);

    return {
      statusCode: 200,
      body: JSON.stringify({
        success: true,
        booking: {
          date: m.date,
          time: m.time,
          serviceName: safeServiceName,
          type: m.type || 'service',
          amount: vd.data.amount,
          email: vd.data.customer.email,
        },
      }),
    };
  } catch (err) {
    console.error('🔥 Booking error:', err);
    return { statusCode: 500, body: JSON.stringify({ error: 'Internal Server Error' }) };
  }
};
