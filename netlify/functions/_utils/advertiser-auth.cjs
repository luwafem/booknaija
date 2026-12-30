// netlify/functions/_utils/advertiser-auth.cjs
// Verifies the advertiser_portal session cookie. Separate secret + explicit
// purpose claim so it can never be accepted by dashboard or admin endpoints.
const cookie = require('cookie');
const jwt = require('jsonwebtoken');
const { createClient } = require('@supabase/supabase-js');

let _sb = null;
function getSupabase() {
  if (!_sb) _sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
  return _sb;
}

function verifyAdvertiser(event) {
  try {
    const secret = process.env.ADVERTISER_JWT_SECRET;
    if (!secret || secret.length < 16) {
      return { valid: false, error: 'Advertiser login is not configured' };
    }
    const cookies = cookie.parse((event.headers && event.headers.cookie) || '');
    const token = cookies.advertiser_token;
    if (!token) return { valid: false, error: 'No advertiser session' };

    const decoded = jwt.verify(token, secret);
    if (!decoded || decoded.purpose !== 'advertiser_portal' || decoded.role !== 'advertiser' || !decoded.sub) {
      return { valid: false, error: 'Invalid session purpose' };
    }
    return { valid: true, advertiserId: decoded.sub, email: decoded.email };
  } catch (err) {
    return { valid: false, error: err.message };
  }
}

module.exports = { verifyAdvertiser, getSupabase };