// netlify/functions/advertiser-session.cjs
// GET  → current advertiser profile + campaign summary (requires advertiser_token cookie)
// POST → logout (clears the HttpOnly cookie)
const cookie = require('cookie');
const { verifyAdvertiser, getSupabase } = require('./_utils/advertiser-auth.cjs');
const { validateCsrf } = require('./_utils/csrf.cjs');

function reply(statusCode, body, headers = {}) {
  return {
    statusCode,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers },
    body: JSON.stringify(body),
  };
}

exports.handler = async (event) => {
  if (event.httpMethod === 'POST') {
    // Logout requires CSRF when a CSRF cookie exists (dashboard/portal pages set one).
    const csrfCookie = /(?:^|;\s*)csrf_token=/.test(event.headers?.cookie || '');
    if (csrfCookie && !validateCsrf(event)) {
      return reply(403, { error: 'Invalid security token. Please refresh and try again.' });
    }
    const secure = process.env.NODE_ENV === 'production' || (process.env.URL || '').startsWith('https://');
    const clear = cookie.serialize('advertiser_token', '', {
      httpOnly: true,
      secure,
      sameSite: 'lax',
      path: '/',
      maxAge: 0,
    });
    return reply(200, { ok: true }, { 'Set-Cookie': clear });
  }

  if (event.httpMethod !== 'GET') return reply(405, { error: 'Method not allowed' });

  const auth = verifyAdvertiser(event);
  if (!auth.valid) return reply(401, { error: 'Not signed in', code: auth.error });

  try {
    const supabase = getSupabase();
    const { data: advertiser, error: advErr } = await supabase
      .from('advertisers')
      .select('id, email, full_name, phone, company, status, last_login_at, created_at')
      .eq('id', auth.advertiserId)
      .maybeSingle();
    if (advErr) throw new Error(advErr.message);
    if (!advertiser) return reply(401, { error: 'Advertiser account not found' });
    if (advertiser.status !== 'active') return reply(403, { error: 'Advertiser account is suspended' });

    const { data: campaigns, error: campErr } = await supabase
      .from('ad_campaigns')
      .select('id, name, kind, status, starts_at, ends_at, payment_status, created_at')
      .eq('advertiser_id', advertiser.id)
      .order('created_at', { ascending: false })
      .limit(50);
    if (campErr) throw new Error(campErr.message);

    return reply(200, { ok: true, advertiser, campaigns: campaigns || [] });
  } catch (err) {
    console.error('advertiser-session error:', err.message);
    return reply(500, { error: 'Unable to load advertiser session.' });
  }
};
