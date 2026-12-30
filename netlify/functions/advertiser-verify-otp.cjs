// netlify/functions/advertiser-verify-otp.cjs
// POST { email, code } → verifies the latest OTP and sets an HttpOnly
// advertiser_token cookie (JWT signed with ADVERTISER_JWT_SECRET, explicit
// purpose claim so it can never be confused with a dashboard/admin token).
const crypto = require('crypto');
const cookie = require('cookie');
const jwt = require('jsonwebtoken');
const { createClient } = require('@supabase/supabase-js');

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);

const MAX_ATTEMPTS = 5;
const SESSION_DAYS = 7;

function reply(statusCode, body, headers = {}) {
  return {
    statusCode,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers },
    body: JSON.stringify(body),
  };
}

function normalizeEmail(value) {
  return String(value || '').trim().toLowerCase();
}

function verifyOtpHash(otp, stored) {
  const [salt, expectedHex] = String(stored || '').split(':');
  if (!salt || !expectedHex) return false;
  const actual = crypto.scryptSync(otp, salt, 32);
  const expected = Buffer.from(expectedHex, 'hex');
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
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
    const code = String(body.code || '').replace(/\s+/g, '');
    if (!email || !/^\d{6}$/.test(code)) {
      return reply(400, { error: 'Enter the 6-digit code from your email.' });
    }

    const secret = process.env.ADVERTISER_JWT_SECRET;
    if (!secret || secret.length < 16) {
      console.error('advertiser-verify-otp: ADVERTISER_JWT_SECRET is not configured');
      return reply(500, { error: 'Advertiser login is not configured on the server.' });
    }

    const { data: otpRow, error: otpErr } = await supabase
      .from('advertiser_otps')
      .select('id, otp_hash, expires_at, attempts, consumed_at')
      .eq('email', email)
      .is('consumed_at', null)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (otpErr) throw new Error(otpErr.message);

    if (!otpRow || new Date(otpRow.expires_at) <= new Date()) {
      return reply(400, { error: 'That code has expired. Request a new one.' });
    }

    if ((otpRow.attempts || 0) >= MAX_ATTEMPTS) {
      await supabase.from('advertiser_otps').update({ consumed_at: new Date().toISOString() }).eq('id', otpRow.id);
      return reply(429, { error: 'Too many incorrect attempts. Request a new code.' });
    }

    if (!verifyOtpHash(code, otpRow.otp_hash)) {
      await supabase.from('advertiser_otps').update({ attempts: (otpRow.attempts || 0) + 1 }).eq('id', otpRow.id);
      return reply(400, { error: 'Incorrect code. Please check your email and try again.' });
    }

    // Consume the code (conditional on still being unconsumed → single use).
    const nowIso = new Date().toISOString();
    const { data: consumed, error: consumeErr } = await supabase
      .from('advertiser_otps')
      .update({ consumed_at: nowIso })
      .eq('id', otpRow.id)
      .is('consumed_at', null)
      .select('id');
    if (consumeErr) throw new Error(consumeErr.message);
    if (!consumed || consumed.length === 0) {
      return reply(400, { error: 'That code was already used. Request a new one.' });
    }

    // Create or fetch the advertiser account.
    const { data: existing, error: advErr } = await supabase
      .from('advertisers')
      .select('id, email, full_name, company, status')
      .eq('email', email)
      .maybeSingle();
    if (advErr) throw new Error(advErr.message);

    if (existing && existing.status === 'suspended') {
      return reply(403, { error: 'This advertiser account has been suspended. Contact support.' });
    }

    let advertiser = existing;
    if (!advertiser) {
      const { data: created, error: createErr } = await supabase
        .from('advertisers')
        .insert({ email, last_login_at: nowIso })
        .select('id, email, full_name, company, status')
        .single();
      if (createErr) throw new Error(createErr.message);
      advertiser = created;
    } else {
      await supabase.from('advertisers').update({ last_login_at: nowIso }).eq('id', advertiser.id);
    }

    const token = jwt.sign(
      {
        sub: advertiser.id,
        email: advertiser.email,
        role: 'advertiser',
        purpose: 'advertiser_portal',
      },
      secret,
      { expiresIn: `${SESSION_DAYS}d` }
    );

    const secure = process.env.NODE_ENV === 'production' || (process.env.URL || '').startsWith('https://');
    const cookieHeader = cookie.serialize('advertiser_token', token, {
      httpOnly: true,
      secure,
      sameSite: 'lax',
      path: '/',
      maxAge: SESSION_DAYS * 24 * 60 * 60,
    });

    return reply(
      200,
      { ok: true, advertiser: { id: advertiser.id, email: advertiser.email, full_name: advertiser.full_name || '', company: advertiser.company || '' } },
      { 'Set-Cookie': cookieHeader }
    );
  } catch (err) {
    console.error('advertiser-verify-otp error:', err.message);
    return reply(500, { error: 'Unable to verify the code right now.' });
  }
};
