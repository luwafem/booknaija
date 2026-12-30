// netlify/functions/advertiser-request-otp.cjs
// POST { email } → emails a 6-digit login code via Resend.
// Groundwork for the Phase 1 self-serve advertiser portal.
const crypto = require('crypto');
const { createClient } = require('@supabase/supabase-js');
const { Resend } = require('resend');

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);

const OTP_TTL_MINUTES = 10;
const MAX_REQUESTS_PER_WINDOW = 3;
const WINDOW_MINUTES = 15;

function reply(statusCode, body) {
  return {
    statusCode,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    body: JSON.stringify(body),
  };
}

function normalizeEmail(value) {
  return String(value || '').trim().toLowerCase();
}

function isEmail(value) {
  return value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value);
}

function hashOtp(otp) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(otp, salt, 32).toString('hex');
  return `${salt}:${hash}`;
}

function ipHash(event) {
  const secret = process.env.ADVERTISER_JWT_SECRET || process.env.AD_LINK_SECRET || 'dev-advertiser-secret';
  const raw = String(
    (event.headers && (event.headers['x-nf-client-connection-ip'] || event.headers['x-forwarded-for'])) || ''
  ).split(',')[0].trim();
  const day = new Date().toISOString().slice(0, 10);
  return crypto.createHmac('sha256', secret).update(`${day}|${raw}`).digest('hex');
}

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return reply(405, { error: 'Method not allowed' });

  try {
    let body;
    try {
      body = JSON.parse(event.body || '{}');
    } catch (_) {
      return reply(400, { error: 'Invalid JSON payload' });
    }
    const email = normalizeEmail(body.email);
    if (!isEmail(email)) return reply(400, { error: 'Enter a valid email address.' });

    // Per-email throttle (defence in depth on top of Netlify rate limits).
    const windowStart = new Date(Date.now() - WINDOW_MINUTES * 60 * 1000).toISOString();
    const { count, error: countErr } = await supabase
      .from('advertiser_otps')
      .select('id', { count: 'exact', head: true })
      .eq('email', email)
      .gte('created_at', windowStart);
    if (countErr) throw new Error(countErr.message);
    if ((count || 0) >= MAX_REQUESTS_PER_WINDOW) {
      return reply(429, { error: 'Too many code requests. Please wait a few minutes and try again.' });
    }

    const resendKey = process.env.RESEND_API_KEY;
    if (!resendKey) {
      console.error('advertiser-request-otp: RESEND_API_KEY is not configured');
      return reply(500, { error: 'Email is not configured on the server.' });
    }

    // One active code at a time: retire older unconsumed codes.
    const nowIso = new Date().toISOString();
    await supabase
      .from('advertiser_otps')
      .update({ consumed_at: nowIso })
      .eq('email', email)
      .is('consumed_at', null);

    const otp = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
    const expiresAt = new Date(Date.now() + OTP_TTL_MINUTES * 60 * 1000).toISOString();

    const { error: insertErr } = await supabase.from('advertiser_otps').insert({
      email,
      otp_hash: hashOtp(otp),
      purpose: 'login',
      expires_at: expiresAt,
      request_ip_hash: ipHash(event),
    });
    if (insertErr) throw new Error(insertErr.message);

    const resend = new Resend(resendKey);
    const from = process.env.EMAIL_FROM || 'Five9 <noreply@five9.com.ng>';
    const { error: sendErr } = await resend.emails.send({
      from,
      to: email,
      subject: 'Your Five9 Advertiser login code',
      text: `Your Five9 Advertiser login code is ${otp}. It expires in ${OTP_TTL_MINUTES} minutes. If you didn't request this, you can ignore this email.`,
      html: `
        <div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;padding:24px;color:#111;">
          <h2 style="margin:0 0 12px;font-size:20px;">Your Five9 Advertiser code</h2>
          <p style="margin:0 0 16px;color:#444;font-size:14px;">Enter this code to sign in to your Five9 Advertiser account:</p>
          <div style="font-size:32px;font-weight:700;letter-spacing:8px;padding:16px 20px;background:#f5f5f4;border-radius:12px;text-align:center;">${otp}</div>
          <p style="margin:16px 0 0;color:#777;font-size:12px;">This code expires in ${OTP_TTL_MINUTES} minutes. If you didn't request it, you can safely ignore this email.</p>
        </div>
      `,
    });
    if (sendErr) {
      console.error('advertiser-request-otp: Resend error:', sendErr.message || sendErr);
      return reply(502, { error: 'Unable to send the code right now. Please try again shortly.' });
    }

    return reply(200, { ok: true, message: 'If this email can receive mail, a login code is on its way.', expires_in: OTP_TTL_MINUTES * 60 });
  } catch (err) {
    console.error('advertiser-request-otp error:', err.message);
    return reply(500, { error: 'Unable to send a login code right now.' });
  }
};
