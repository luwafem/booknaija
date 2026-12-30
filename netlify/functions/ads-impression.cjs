// netlify/functions/ads-impression.cjs
// Records a naive impression from the signed token issued by ads-serve.
// Never stores raw IPs: only daily-salted HMAC hashes of IP+UA / IP.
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

function extractToken(event) {
  if (event.httpMethod === 'GET') {
    return cleanString((event.queryStringParameters || {}).t, 2048);
  }
  const body = parseBody(event);
  if (body && typeof body.token === 'string') return cleanString(body.token, 2048);
  return cleanString((event.queryStringParameters || {}).t, 2048);
}

function recordHandler(eventType) {
  return async (event) => {
    if (event.httpMethod === 'OPTIONS') return preflight();
    if (!['GET', 'POST'].includes(event.httpMethod)) return json(405, { error: 'Method not allowed' });

    const token = extractToken(event);
    if (!token) return json(400, { error: 'Missing token' }, CORS_HEADERS);

    const payload = verifyToken(token);
    if (!payload || payload.typ !== eventType) {
      return json(401, { error: 'Invalid or expired token' }, CORS_HEADERS);
    }

    try {
      const day = utcDayString();
      const row = {
        campaign_id: payload.cid,
        creative_id: payload.cr,
        business_slug: payload.bs || null,
        page_type: payload.pg || null,
        placement: payload.pl || null,
        event_type: eventType === 'imp' ? 'impression' : 'view',
        event_day: day,
        device: getDeviceType(event),
        visitor_hash: hashVisitor(event, day),
        ip_hash: hashIp(event, day),
        dedupe_key: `${eventType}:${payload.jti}`,
      };

      const { error } = await sb().from('ad_events').insert(row);
      if (error) {
        if (error.code === '23505') {
          return json(200, { ok: true, duplicate: true }, CORS_HEADERS);
        }
        // Campaign/creative removed between serve and event: drop quietly.
        if (error.code === '23503') {
          return json(200, { ok: true, ignored: true }, CORS_HEADERS);
        }
        console.error(`ads-${eventType === 'imp' ? 'impression' : 'view'} insert failed:`, error.message);
        return json(500, { ok: false }, CORS_HEADERS);
      }
      return json(200, { ok: true }, CORS_HEADERS);
    } catch (err) {
      console.error(`ads-${eventType} error:`, err.message);
      return json(500, { ok: false }, CORS_HEADERS);
    }
  };
}

exports.handler = recordHandler('imp');
