// netlify/functions/ads-click.cjs
// GET /api/ads/v1/click?t=<signed token> → records the click and 302s to the
// validated destination (with utm_source etc. appended for website links).
const { createClient } = require('@supabase/supabase-js');
const {
  verifyToken,
  getDeviceType,
  utcDayString,
  hashVisitor,
  hashIp,
  cleanString,
  buildClickUrl,
  getSiteUrl,
} = require('./_utils/ad-utils.cjs');

let _sb = null;
function sb() {
  if (!_sb) _sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
  return _sb;
}

function redirect(location, extraHeaders = {}) {
  return {
    statusCode: 302,
    headers: {
      Location: location,
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'no-referrer',
      'X-Robots-Tag': 'noindex, nofollow',
      ...extraHeaders,
    },
    body: '',
  };
}

exports.handler = async (event) => {
  if (event.httpMethod !== 'GET' && event.httpMethod !== 'HEAD') {
    return { statusCode: 405, headers: { Allow: 'GET' }, body: 'Method not allowed' };
  }

  const fallback = getSiteUrl();
  const token = cleanString((event.queryStringParameters || {}).t, 2048);
  const payload = verifyToken(token);
  if (!payload || payload.typ !== 'click') {
    return redirect(fallback);
  }

  const supabase = sb();
  const fallbackForBusiness = payload.bs ? `${fallback}/${encodeURIComponent(payload.bs)}` : fallback;

  try {
    const now = new Date();
    const { data: creative, error: crErr } = await supabase
      .from('ad_creatives')
      .select('id, campaign_id, destination_type, destination, active')
      .eq('id', payload.cr)
      .eq('campaign_id', payload.cid)
      .maybeSingle();

    if (crErr || !creative || creative.active === false) {
      return redirect(fallbackForBusiness);
    }

    const { data: campaign, error: campErr } = await supabase
      .from('ad_campaigns')
      .select('id, kind, status, starts_at, ends_at')
      .eq('id', payload.cid)
      .maybeSingle();

    if (campErr || !campaign || campaign.status !== 'active') {
      return redirect(fallbackForBusiness);
    }
    if (campaign.starts_at && new Date(campaign.starts_at) > now) return redirect(fallbackForBusiness);
    if (campaign.ends_at && new Date(campaign.ends_at) <= now) return redirect(fallbackForBusiness);

    const destination = buildClickUrl(creative, campaign);
    if (!destination) {
      console.error('ads-click: destination failed validation for creative', creative.id);
      return redirect(fallbackForBusiness);
    }

    // Record click (best effort; never block the redirect on logging).
    try {
      const day = utcDayString();
      const { error: evErr } = await supabase.from('ad_events').insert({
        campaign_id: campaign.id,
        creative_id: creative.id,
        business_slug: payload.bs || null,
        page_type: payload.pg || null,
        placement: payload.pl || null,
        event_type: 'click',
        event_day: day,
        device: getDeviceType(event),
        visitor_hash: hashVisitor(event, day),
        ip_hash: hashIp(event, day),
        dedupe_key: null,
      });
      if (evErr) console.error('ads-click event insert failed:', evErr.message);
    } catch (logErr) {
      console.error('ads-click logging error:', logErr.message);
    }

    return redirect(destination);
  } catch (err) {
    console.error('ads-click error:', err.message);
    return redirect(fallback);
  }
};
