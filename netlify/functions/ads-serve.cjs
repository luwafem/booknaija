// netlify/functions/ads-serve.cjs
// GET/POST /api/ads/v1/serve?slug=<business>&page=profile|property|booking&placement=banner|sticky
// Returns the eligible pool (max 5) with per-showing signed URLs, or suppressed=true.
const { createClient } = require('@supabase/supabase-js');
const {
  ROTATION_MS,
  POOL_LIMIT,
  PAGE_TYPES,
  PLACEMENTS,
  CORS_HEADERS,
  json,
  preflight,
  parseBody,
  getDeviceType,
  signToken,
  cleanString,
  matchesTargeting,
  findRestrictionMatches,
} = require('./_utils/ad-utils.cjs');

let _sb = null;
function sb() {
  if (!_sb) _sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
  return _sb;
}

const KIND_WEIGHT = { paid: 0, legacy: 1, house: 2 };

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return preflight();
  if (!['GET', 'POST'].includes(event.httpMethod)) return json(405, { error: 'Method not allowed' });

  let params = {};
  if (event.httpMethod === 'POST') {
    const body = parseBody(event);
    if (body === null) return json(400, { error: 'Invalid JSON body' });
    params = body;
  } else {
    params = event.queryStringParameters || {};
  }

  const slug = cleanString(params.slug, 120);
  const page = cleanString(params.page || 'profile', 20).toLowerCase();
  const placement = cleanString(params.placement || 'banner', 20).toLowerCase();

  if (!slug) return json(400, { error: 'slug is required' });
  if (!PAGE_TYPES.includes(page)) return json(400, { error: 'Invalid page type' });
  if (!PLACEMENTS.includes(placement)) return json(400, { error: 'Invalid placement' });

  try {
    if (!process.env.AD_LINK_SECRET || process.env.AD_LINK_SECRET.length < 16) {
      console.error('ads-serve: AD_LINK_SECRET is not configured');
      return json(503, { error: 'Ads are not configured' }, CORS_HEADERS);
    }

    const supabase = sb();
    const { data: business, error: bizErr } = await supabase
      .from('businesses')
      .select('id, slug, business_type, state, city, ads_enabled, ad_free_until')
      .eq('slug', slug)
      .maybeSingle();

    if (bizErr) {
      console.error('ads-serve: business lookup failed:', bizErr.message);
      return json(500, { error: 'Lookup failed' }, CORS_HEADERS);
    }
    if (!business) return json(404, { error: 'Business not found' }, CORS_HEADERS);

    const now = new Date();
    const base = {
      rotation_ms: ROTATION_MS,
      placement,
      page,
      business: { slug: business.slug },
    };

    // Admin kill switch: render nothing at all (not even house/AdSense).
    if (business.ads_enabled === false) {
      return json(200, { ...base, suppressed: true, reason: 'disabled', pool: [] }, CORS_HEADERS);
    }

    // Ad-free add-on (paid, comped, or legacy migration): hides every ad container.
    if (business.ad_free_until && new Date(business.ad_free_until) > now) {
      return json(
        200,
        { ...base, suppressed: true, reason: 'ad_free', ad_free_until: business.ad_free_until, pool: [] },
        CORS_HEADERS
      );
    }

    const nowIso = now.toISOString();
    const { data: campaigns, error: campErr } = await supabase
      .from('ad_campaigns')
      .select('id, advertiser_id, kind, status, starts_at, ends_at, targeting, max_impressions, priority, created_at')
      .eq('status', 'active')
      .order('priority', { ascending: false })
      .order('created_at', { ascending: true });

    if (campErr) {
      console.error('ads-serve: campaign fetch failed:', campErr.message);
      return json(500, { error: 'Campaign lookup failed' }, CORS_HEADERS);
    }

    const live = (campaigns || []).filter((c) => {
      if (c.starts_at && new Date(c.starts_at) > now) return false;
      if (c.ends_at && new Date(c.ends_at) <= now) return false;
      return true;
    });

    if (live.length === 0) {
      return json(200, { ...base, suppressed: false, pool: [] }, CORS_HEADERS);
    }

    const campaignIds = live.map((c) => c.id);
    const [{ data: creatives, error: crErr }, { data: restrictions, error: rErr }] = await Promise.all([
      supabase
        .from('ad_creatives')
        .select('id, campaign_id, title, body, cta_text, image_url, media_type, destination_type, destination, active, created_at')
        .in('campaign_id', campaignIds)
        .eq('active', true)
        .order('created_at', { ascending: true }),
      supabase.from('ad_restrictions').select('type, value, active').eq('active', true),
    ]);

    if (crErr) {
      console.error('ads-serve: creative fetch failed:', crErr.message);
      return json(500, { error: 'Creative lookup failed' }, CORS_HEADERS);
    }
    if (rErr) console.error('ads-serve: restriction fetch failed (continuing):', rErr.message);

    const creativeByCampaign = new Map();
    for (const cr of creatives || []) {
      if (!creativeByCampaign.has(cr.campaign_id)) creativeByCampaign.set(cr.campaign_id, cr);
    }

    // Dormant impression cap: skip campaigns already at/over their limit.
    const capped = live.filter((c) => c.max_impressions != null);
    const impCounts = new Map();
    if (capped.length) {
      const { data: stats } = await supabase
        .from('ad_stats_daily')
        .select('campaign_id, naive_impressions')
        .in('campaign_id', capped.map((c) => c.id));
      for (const s of stats || []) {
        impCounts.set(s.campaign_id, (impCounts.get(s.campaign_id) || 0) + Number(s.naive_impressions || 0));
      }
    }

    const ctx = {
      businessType: business.business_type || '',
      state: business.state || '',
      city: business.city || '',
      page,
      device: getDeviceType(event),
    };

    const eligible = live
      .filter((c) => {
        const creative = creativeByCampaign.get(c.id);
        if (!creative) return false;
        if (c.max_impressions != null && (impCounts.get(c.id) || 0) >= Number(c.max_impressions)) return false;
        if (!matchesTargeting(c.targeting, ctx)) return false;
        // House campaigns are exempt from the paid-ad restriction list.
        if (c.kind !== 'house' && (restrictions || []).length) {
          const matches = findRestrictionMatches({ name: '', creative }, restrictions || []);
          if (matches.length) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const w = (KIND_WEIGHT[a.kind] ?? 2) - (KIND_WEIGHT[b.kind] ?? 2);
        if (w !== 0) return w;
        const p = (b.priority || 0) - (a.priority || 0);
        if (p !== 0) return p;
        return new Date(a.created_at || 0) - new Date(b.created_at || 0);
      });

    // Paid/legacy ads rank first; house ads fill remaining slots up to POOL_LIMIT.
    const nonHouse = eligible.filter((c) => c.kind !== 'house');
    const house = eligible.filter((c) => c.kind === 'house');
    const selected = [...nonHouse, ...house].slice(0, POOL_LIMIT);

    // Relative API paths keep events same-origin (previews, local dev, prod).
    // External embeds can prefix these with the site origin later.
    const apiBase = '';

    const pool = selected.map((c) => {
      const cr = creativeByCampaign.get(c.id);
      const tokenBase = {
        cid: c.id,
        cr: cr.id,
        bs: business.slug,
        bid: business.id,
        pg: page,
        pl: placement,
      };
      const impressionToken = signToken({ ...tokenBase, typ: 'imp' }, 30 * 60);
      const viewToken = signToken({ ...tokenBase, typ: 'view' }, 30 * 60);
      const clickToken = signToken({ ...tokenBase, typ: 'click' }, 6 * 60 * 60);
      const q = (t) => encodeURIComponent(t);

      return {
        key: cr.id,
        title: cr.title,
        body: cr.body || '',
        cta_text: cr.cta_text || 'Learn More',
        image_url: cr.image_url || '',
        is_house: c.kind === 'house',
        label: c.kind === 'house' ? 'From Five9' : 'Sponsored',
        impression_url: `${apiBase}/api/ads/v1/impression?t=${q(impressionToken)}`,
        view_url: `${apiBase}/api/ads/v1/view?t=${q(viewToken)}`,
        click_url: `${apiBase}/api/ads/v1/click?t=${q(clickToken)}`,
      };
    });

    return json(
      200,
      {
        ...base,
        suppressed: false,
        reason: null,
        ad_free_until: null,
        target: { state: business.state || null, city: business.city || null, device: ctx.device },
        pool,
      },
      CORS_HEADERS
    );
  } catch (err) {
    console.error('ads-serve error:', err.message);
    return json(500, { error: 'Unable to serve ads' }, CORS_HEADERS);
  }
};
