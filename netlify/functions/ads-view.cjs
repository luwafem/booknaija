// netlify/functions/ads-view.cjs
// Records a viewable impression (≥50% visible for ≥1 continuous second).
// Same recorder shape as ads-impression, but only accepts typ='view' tokens.
const { createClient } = require('@supabase/supabase-js');
const {
  CORS_HEADERS,
  json,
  preflight,
  parseBody,
  verifyToken,
  getDeviceType,
  utcDayString,
  hashVisitor,
  hashIp,
  cleanString,
} = require('./_utils/ad-utils.cjs');

let _sb = null;
function sb() {
  if (!_sb) _sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
  return _sb;
}

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return preflight();
  if (!['GET', 'POST'].includes(event.httpMethod)) return json(405, { error: 'Method not allowed' });

  let token = '';
  if (event.httpMethod === 'GET') {
    token = cleanString((event.queryStringParameters || {}).t, 2048);
  } else {
    const body = parseBody(event);
    token = cleanString((body && body.token) || (event.queryStringParameters || {}).t, 2048);
  }
  if (!token) return json(400, { error: 'Missing token' }, CORS_HEADERS);

  const payload = verifyToken(token);
  if (!payload || payload.typ !== 'view') {
    return json(401, { error: 'Invalid or expired token' }, CORS_HEADERS);
  }

  try {
    const day = utcDayString();
    const { error } = await sb()
      .from('ad_events')
      .insert({
        campaign_id: payload.cid,
        creative_id: payload.cr,
        business_slug: payload.bs || null,
        page_type: payload.pg || null,
        placement: payload.pl || null,
        event_type: 'view',
        event_day: day,
        device: getDeviceType(event),
        visitor_hash: hashVisitor(event, day),
        ip_hash: hashIp(event, day),
        dedupe_key: `view:${payload.jti}`,
      });

    if (error) {
      if (error.code === '23505') return json(200, { ok: true, duplicate: true }, CORS_HEADERS);
      if (error.code === '23503') return json(200, { ok: true, ignored: true }, CORS_HEADERS);
      console.error('ads-view insert failed:', error.message);
      return json(500, { ok: false }, CORS_HEADERS);
    }
    return json(200, { ok: true }, CORS_HEADERS);
  } catch (err) {
    console.error('ads-view error:', err.message);
    return json(500, { ok: false }, CORS_HEADERS);
  }
};
