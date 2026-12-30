// netlify/functions/admin-ads.cjs
// Admin API for the Five9 ad system (Phase 0, admin-sold).
// Auth: verifyAdmin(event) (admin_token cookie) + CSRF on POST.
// GET  action=bootstrap | ad_free_lookup&slug=...
// POST { action, ... } - see switch at the bottom.
const { createClient } = require('@supabase/supabase-js');
const { verifyAdmin } = require('./_utils/admin-utils.cjs');
const { validateCsrf } = require('./_utils/csrf.cjs');
const { grantAdFree } = require('./_utils/ad-free.cjs');
const {
  cleanString,
  sanitizeTargeting,
  validateCreativeInput,
  findRestrictionMatches,
  isUuid,
  PAGE_TYPES,
  DEST_TYPES,
} = require('./_utils/ad-utils.cjs');

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);

function reply(statusCode, body) {
  return {
    statusCode,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    body: JSON.stringify(body),
  };
}

function toIsoOrNull(value) {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function emailOk(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value);
}

function newCampaignId() {
  return require('crypto').randomUUID();
}

async function logAdmin(message, metadata = {}) {
  try {
    await supabase.from('system_logs').insert({ level: 'info', source: 'admin-ads', message, metadata });
  } catch (_) { /* logging must never break the request */ }
}

// ─────────────────────────────────────────────────────────────────────────────
// Reads
// ─────────────────────────────────────────────────────────────────────────────
async function loadBootstrap() {
  const [packagesRes, campaignsRes, restrictionsRes, advertisersRes, statsRes, ordersRes] = await Promise.all([
    supabase.from('ad_packages').select('*').order('sort_order', { ascending: true }),
    supabase
      .from('ad_campaigns')
      .select('*, ad_creatives(*), advertisers(id, email, full_name, company, status)')
      .order('created_at', { ascending: false })
      .limit(300),
    supabase.from('ad_restrictions').select('*').order('created_at', { ascending: false }),
    supabase.from('advertisers').select('id, email, full_name, phone, company, status, created_at, last_login_at').order('created_at', { ascending: false }).limit(200),
    supabase.from('ad_stats_daily').select('campaign_id, day, naive_impressions, viewable_impressions, clicks'),
    supabase.from('ad_free_orders').select('*').order('created_at', { ascending: false }).limit(100),
  ]);

  const firstErr = packagesRes.error || campaignsRes.error || restrictionsRes.error || advertisersRes.error;
  if (firstErr) throw new Error(firstErr.message);
  if (statsRes.error) console.error('admin-ads stats read failed:', statsRes.error.message);
  if (ordersRes.error) console.error('admin-ads orders read failed:', ordersRes.error.message);

  const todayUtc = new Date().toISOString().slice(0, 10);
  const sevenAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const statsByCampaign = new Map();
  for (const row of statsRes.data || []) {
    let s = statsByCampaign.get(row.campaign_id);
    if (!s) {
      s = { naive: 0, viewable: 0, clicks: 0, today_naive: 0, last7_naive: 0, last7_viewable: 0, last7_clicks: 0 };
      statsByCampaign.set(row.campaign_id, s);
    }
    const naive = Number(row.naive_impressions || 0);
    const viewable = Number(row.viewable_impressions || 0);
    const clicks = Number(row.clicks || 0);
    s.naive += naive; s.viewable += viewable; s.clicks += clicks;
    if (row.day === todayUtc) s.today_naive += naive;
    if (row.day >= sevenAgo) { s.last7_naive += naive; s.last7_viewable += viewable; s.last7_clicks += clicks; }
  }

  const campaigns = (campaignsRes.data || []).map((c) => {
    const creatives = Array.isArray(c.ad_creatives) ? c.ad_creatives : [];
    const stats = statsByCampaign.get(c.id) || { naive: 0, viewable: 0, clicks: 0, today_naive: 0, last7_naive: 0, last7_viewable: 0, last7_clicks: 0 };
    return {
      ...c,
      advertiser: c.advertisers || null,
      advertisers: undefined,
      creative: creatives[0] || null,
      ad_creatives: undefined,
      stats: {
        ...stats,
        ctr: stats.naive > 0 ? (stats.clicks / stats.naive) * 100 : 0,
      },
    };
  });

  const activeCampaigns = campaigns.filter((c) => c.status === 'active').length;
  const pendingReview = campaigns.filter((c) => c.status === 'pending_review').length;
  const impressionsToday = [...statsByCampaign.values()].reduce((acc, s) => acc + s.today_naive, 0);

  return {
    ok: true,
    packages: packagesRes.data || [],
    campaigns,
    restrictions: restrictionsRes.data || [],
    advertisers: advertisersRes.data || [],
    orders: ordersRes.data || [],
    summary: { activeCampaigns, pendingReview, impressionsToday },
    meta: { page_types: PAGE_TYPES, destination_types: DEST_TYPES },
  };
}

async function loadAdFreeLookup(slug) {
  const s = cleanString(slug, 120);
  if (!s) throw Object.assign(new Error('slug is required'), { status: 400 });
  const { data: biz, error } = await supabase
    .from('businesses')
    .select('id, slug, name, state, city, ad_free_until, ads_enabled, active, email')
    .eq('slug', s)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!biz) throw Object.assign(new Error('Business not found'), { status: 404 });

  const { data: orders, error: ordErr } = await supabase
    .from('ad_free_orders')
    .select('*')
    .eq('business_slug', s)
    .order('created_at', { ascending: false })
    .limit(30);
  if (ordErr) throw new Error(ordErr.message);

  return { ok: true, business: biz, orders: orders || [] };
}

// ─────────────────────────────────────────────────────────────────────────────
// Campaigns
// ─────────────────────────────────────────────────────────────────────────────
async function saveCampaign(input, adminLabel) {
  const id = input.id && isUuid(input.id) ? input.id : null;
  let existing = null;
  let existingCreative = null;

  if (id) {
    const { data: camp, error } = await supabase.from('ad_campaigns').select('*').eq('id', id).maybeSingle();
    if (error) throw new Error(error.message);
    if (!camp) throw Object.assign(new Error('Campaign not found'), { status: 404 });
    existing = camp;
    const { data: cr, error: crErr } = await supabase
      .from('ad_creatives')
      .select('*')
      .eq('campaign_id', id)
      .order('created_at', { ascending: true })
      .limit(1)
      .maybeSingle();
    if (crErr) throw new Error(crErr.message);
    existingCreative = cr;
  }

  const kind = existing ? existing.kind : (input.kind === 'house' ? 'house' : 'paid');
  const name = cleanString(input.name, 120) || (existing ? existing.name : '');
  if (!name) throw Object.assign(new Error('Campaign name is required'), { status: 400 });

  const allowInternal = kind === 'house';
  const creative = validateCreativeInput(input.creative || {}, { allowInternal, legacy: kind === 'legacy' });

  // Restricted keyword/domain policy applies to every non-house campaign.
  if (kind !== 'house') {
    const { data: restrictions, error: rErr } = await supabase.from('ad_restrictions').select('type, value, active').eq('active', true);
    if (rErr) throw new Error(rErr.message);
    const matches = findRestrictionMatches({ name, creative }, restrictions || []);
    if (matches.length) {
      return {
        ok: false,
        status: 422,
        error: `Creative matches restricted ${matches.map((m) => `${m.type}:${m.value}`).join(', ')}`,
        matches,
      };
    }
  }

  // Advertiser binding (optional for admin-sold offline deals).
  let advertiserId = existing ? existing.advertiser_id : null;
  if (input.advertiser_id) {
    if (!isUuid(input.advertiser_id)) throw Object.assign(new Error('Invalid advertiser'), { status: 400 });
    advertiserId = input.advertiser_id;
  } else if (input.advertiser_email && cleanString(input.advertiser_email, 254)) {
    const email = cleanString(input.advertiser_email, 254).toLowerCase();
    if (!emailOk(email)) throw Object.assign(new Error('Advertiser email is not valid'), { status: 400 });
    const { data: adv, error: advErr } = await supabase.from('advertisers').select('id').eq('email', email).maybeSingle();
    if (advErr) throw new Error(advErr.message);
    if (adv) {
      advertiserId = adv.id;
    } else {
      const { data: created, error: createErr } = await supabase
        .from('advertisers')
        .insert({
          email,
          full_name: cleanString(input.advertiser_name, 120) || null,
          company: cleanString(input.advertiser_company, 120) || null,
        })
        .select('id')
        .single();
      if (createErr) throw new Error(createErr.message);
      advertiserId = created.id;
    }
  } else if (input.advertiser_id === null || input.advertiser_email === '') {
    if (kind !== 'house') advertiserId = null;
  }

  // Package snapshot (price + duration fixed at sale time).
  let packageId = existing ? existing.package_id : null;
  let packageName = existing ? existing.package_name : null;
  let durationDays = existing ? existing.duration_days : null;
  let priceKobo = existing ? existing.price_kobo : 0;

  if (input.package_id !== undefined) {
    if (!input.package_id) {
      packageId = null;
    } else {
      if (!isUuid(input.package_id)) throw Object.assign(new Error('Invalid package'), { status: 400 });
      const { data: pkg, error: pkgErr } = await supabase.from('ad_packages').select('*').eq('id', input.package_id).maybeSingle();
      if (pkgErr) throw new Error(pkgErr.message);
      if (!pkg) throw Object.assign(new Error('Package not found'), { status: 400 });
      packageId = pkg.id;
      packageName = pkg.name;
      durationDays = pkg.duration_days;
      priceKobo = pkg.price_kobo;
    }
  }
  if (input.duration_days !== undefined && input.duration_days !== null && input.duration_days !== '') {
    const d = Number(input.duration_days);
    if (!Number.isInteger(d) || d < 1 || d > 365) throw Object.assign(new Error('Duration must be between 1 and 365 days'), { status: 400 });
    durationDays = d;
  }
  if (input.price_kobo !== undefined && input.price_kobo !== null && input.price_kobo !== '') {
    const p = Number(input.price_kobo);
    if (!Number.isFinite(p) || p < 0) throw Object.assign(new Error('Price cannot be negative'), { status: 400 });
    priceKobo = Math.round(p);
  }

  let targeting;
  try {
    targeting = sanitizeTargeting(input.targeting || {});
  } catch (tErr) {
    throw Object.assign(new Error(tErr.message), { status: 400 });
  }

  let maxImpressions = existing ? existing.max_impressions : null;
  if (input.max_impressions !== undefined) {
    if (input.max_impressions === null || input.max_impressions === '') maxImpressions = null;
    else {
      const m = Number(input.max_impressions);
      if (!Number.isInteger(m) || m < 1) throw Object.assign(new Error('max_impressions must be a positive integer'), { status: 400 });
      maxImpressions = m;
    }
  }

  const now = new Date();
  const nowIso = now.toISOString();

  const startsAt = input.starts_at !== undefined ? toIsoOrNull(input.starts_at) : (existing ? existing.starts_at : null);
  let endsAt = input.ends_at !== undefined ? toIsoOrNull(input.ends_at) : (existing ? existing.ends_at : null);

  const paymentStatus = ['unpaid', 'paid', 'comp', 'offline'].includes(input.payment_status)
    ? input.payment_status
    : (existing ? existing.payment_status : (kind === 'house' || kind === 'legacy' ? 'comp' : 'unpaid'));
  const paymentMethod = ['offline', 'paystack', 'comp', 'legacy'].includes(input.payment_method)
    ? input.payment_method
    : (existing ? existing.payment_method : (kind === 'house' || kind === 'legacy' ? 'comp' : null));

  const priority = input.priority !== undefined && Number.isFinite(Number(input.priority)) ? Math.trunc(Number(input.priority)) : (existing ? existing.priority : 0);

  // Decide target status.
  let status = existing ? existing.status : 'draft';
  const wantsPublish = input.publish === true;
  const wantsReview = input.submit_review === true;

  if (wantsPublish) {
    status = 'active';
  } else if (wantsReview) {
    status = 'pending_review';
  } else if (!existing) {
    status = 'draft';
  }

  // Live creative edits on serving/reviewable campaigns re-enter review unless
  // the admin publishes explicitly in the same save.
  const creativeChanged = !existingCreative || ['title', 'body', 'cta_text', 'image_url', 'destination_type', 'destination', 'media_type']
    .some((k) => String(existingCreative[k] || '') !== String(creative[k] || ''));
  const wasLive = existing && ['active', 'paused', 'approved', 'pending_review'].includes(existing.status);
  if (existing && wasLive && creativeChanged && !wantsPublish) status = 'pending_review';

  if (status === 'active') {
    if (!endsAt && durationDays) {
      const startBase = startsAt ? new Date(startsAt) : now;
      endsAt = new Date(startBase.getTime() + durationDays * 24 * 60 * 60 * 1000).toISOString();
    }
    if (endsAt && new Date(endsAt) <= now) {
      throw Object.assign(new Error('End date is already in the past. Update the flight dates before publishing'), { status: 400 });
    }
  }

  if (startsAt && endsAt && new Date(endsAt) <= new Date(startsAt)) {
    throw Object.assign(new Error('End date must be after the start date'), { status: 400 });
  }

  const campaignRow = {
    name,
    advertiser_id: advertiserId,
    kind,
    status,
    package_id: packageId,
    package_name: packageName,
    duration_days: durationDays,
    price_kobo: priceKobo,
    payment_status: paymentStatus,
    payment_method: paymentMethod,
    starts_at: status === 'active' && !startsAt ? nowIso : startsAt,
    ends_at: endsAt,
    targeting,
    max_impressions: maxImpressions,
    priority,
    review_note: input.review_note !== undefined ? cleanString(input.review_note, 500) || null : (existing ? existing.review_note : null),
    created_by_admin: true,
  };

  if (status === 'active' && !(existing && existing.activated_at)) campaignRow.activated_at = nowIso;

  let campaignId = id;
  if (existing) {
    const { error } = await supabase.from('ad_campaigns').update(campaignRow).eq('id', id);
    if (error) throw new Error(error.message);
    if (wantsPublish) {
      await supabase.from('ad_campaigns').update({ reviewed_by: adminLabel, reviewed_at: nowIso, rejection_reason: null }).eq('id', id);
    }
  } else {
    campaignId = newCampaignId();
    const { error } = await supabase.from('ad_campaigns').insert({ id: campaignId, ...campaignRow }).select('id').single();
    if (error) throw new Error(error.message);
  }

  // Creative (single creative per campaign in Phase 0).
  if (existingCreative) {
    const { error: crErr } = await supabase
      .from('ad_creatives')
      .update({ ...creative, active: true })
      .eq('id', existingCreative.id);
    if (crErr) throw new Error(crErr.message);
  } else {
    const { error: crErr } = await supabase
      .from('ad_creatives')
      .insert({ campaign_id: campaignId, ...creative, active: true });
    if (crErr) throw new Error(crErr.message);
  }

  const { data: saved, error: fetchErr } = await supabase
    .from('ad_campaigns')
    .select('*, ad_creatives(*)')
    .eq('id', campaignId)
    .single();
  if (fetchErr) throw new Error(fetchErr.message);

  await logAdmin(`Saved campaign "${name}" (${status})`, { campaignId, kind, status });
  return { ok: true, campaign: saved };
}

async function setCampaignStatus(input, adminLabel) {
  const id = input.id;
  if (!isUuid(id)) throw Object.assign(new Error('Invalid campaign id'), { status: 400 });
  const action = cleanString(input.status || input.action, 30).toLowerCase();

  const { data: camp, error } = await supabase.from('ad_campaigns').select('*').eq('id', id).maybeSingle();
  if (error) throw new Error(error.message);
  if (!camp) throw Object.assign(new Error('Campaign not found'), { status: 404 });

  const now = new Date();
  const nowIso = now.toISOString();
  const update = {};
  const note = cleanString(input.reason || input.note, 500) || null;

  switch (action) {
    case 'approve':
      if (!['pending_review', 'approved'].includes(camp.status)) {
        throw Object.assign(new Error(`Cannot approve a ${camp.status} campaign`), { status: 409 });
      }
      update.status = 'approved';
      update.reviewed_by = adminLabel;
      update.reviewed_at = nowIso;
      update.rejection_reason = null;
      if (note) update.review_note = note;
      break;

    case 'activate': {
      if (camp.status === 'active') return { ok: true, campaign: camp, unchanged: true };
      if (!['draft', 'approved', 'pending_review', 'paused'].includes(camp.status)) {
        throw Object.assign(new Error(`Cannot activate a ${camp.status} campaign`), { status: 409 });
      }
      if (camp.kind !== 'house') {
        // Re-check moderation policy at activation time so a restriction added
        // after a draft was saved (or a campaign approved earlier) can't be
        // bypassed by activating it later.
        const [{ data: cr }, { data: restrictions, error: rErr }] = await Promise.all([
          supabase.from('ad_creatives').select('*').eq('campaign_id', camp.id).order('created_at', { ascending: true }).limit(1).maybeSingle(),
          supabase.from('ad_restrictions').select('type, value, active').eq('active', true),
        ]);
        if (rErr) throw new Error(rErr.message);
        if (!cr) throw Object.assign(new Error('Campaign has no creative to activate'), { status: 400 });
        const matches = findRestrictionMatches({ name: camp.name, creative: cr }, restrictions || []);
        if (matches.length) {
          return {
            ok: false,
            status: 422,
            error: `Creative matches restricted ${matches.map((m) => `${m.type}:${m.value}`).join(', ')}`,
            matches,
          };
        }
      }
      let startsAt = camp.starts_at || nowIso;
      let endsAt = camp.ends_at;
      if (!endsAt && camp.duration_days) {
        endsAt = new Date(new Date(startsAt).getTime() + camp.duration_days * 24 * 60 * 60 * 1000).toISOString();
      }
      if (camp.kind !== 'house' && !endsAt) {
        throw Object.assign(new Error('Set an end date or package before activating'), { status: 400 });
      }
      if (endsAt && new Date(endsAt) <= now) {
        throw Object.assign(new Error('End date has already passed. Extend the flight first'), { status: 400 });
      }
      update.status = 'active';
      update.starts_at = startsAt;
      update.ends_at = endsAt;
      update.activated_at = nowIso;
      update.paused_at = null;
      update.reviewed_by = camp.reviewed_by || adminLabel;
      update.reviewed_at = camp.reviewed_at || nowIso;
      update.rejection_reason = null;
      break;
    }

    case 'pause':
      if (!['active', 'approved'].includes(camp.status)) {
        throw Object.assign(new Error(`Cannot pause a ${camp.status} campaign`), { status: 409 });
      }
      update.status = 'paused';
      update.paused_at = nowIso;
      break;

    case 'resume':
      if (camp.status !== 'paused') throw Object.assign(new Error('Only paused campaigns can be resumed'), { status: 409 });
      if (camp.ends_at && new Date(camp.ends_at) <= now) {
        update.status = 'ended';
        update.ended_at = nowIso;
      } else {
        update.status = 'active';
        update.paused_at = null;
      }
      break;

    case 'reject':
      if (!['pending_review', 'approved', 'draft'].includes(camp.status)) {
        throw Object.assign(new Error(`Cannot reject a ${camp.status} campaign`), { status: 409 });
      }
      update.status = 'rejected';
      update.rejection_reason = note || 'Rejected by admin';
      update.reviewed_by = adminLabel;
      update.reviewed_at = nowIso;
      break;

    case 'submit_review':
      if (!['draft', 'rejected'].includes(camp.status)) {
        throw Object.assign(new Error(`Cannot submit a ${camp.status} campaign for review`), { status: 409 });
      }
      update.status = 'pending_review';
      update.rejection_reason = null;
      break;

    case 'end':
      if (['ended'].includes(camp.status)) return { ok: true, campaign: camp, unchanged: true };
      if (!['active', 'paused', 'approved', 'pending_review'].includes(camp.status)) {
        throw Object.assign(new Error(`Cannot end a ${camp.status} campaign`), { status: 409 });
      }
      update.status = 'ended';
      update.ended_at = nowIso;
      break;

    default:
      throw Object.assign(new Error('Unknown status action'), { status: 400 });
  }

  const { data: updated, error: updErr } = await supabase
    .from('ad_campaigns')
    .update(update)
    .eq('id', id)
    .select('*, ad_creatives(*)')
    .single();
  if (updErr) throw new Error(updErr.message);

  await logAdmin(`Campaign ${camp.name}: ${action}`, { campaignId: id, from: camp.status, to: update.status });
  return { ok: true, campaign: updated };
}

async function deleteCampaign(input) {
  const id = input.id;
  if (!isUuid(id)) throw Object.assign(new Error('Invalid campaign id'), { status: 400 });
  const { data: camp, error } = await supabase.from('ad_campaigns').select('id, name, status, kind').eq('id', id).maybeSingle();
  if (error) throw new Error(error.message);
  if (!camp) throw Object.assign(new Error('Campaign not found'), { status: 404 });
  if (camp.kind === 'legacy') throw Object.assign(new Error('Legacy campaigns are kept for history and cannot be deleted'), { status: 409 });
  if (!['draft', 'rejected', 'ended'].includes(camp.status)) {
    throw Object.assign(new Error('Only draft, rejected, or ended campaigns can be deleted'), { status: 409 });
  }
  const { error: delErr } = await supabase.from('ad_campaigns').delete().eq('id', id);
  if (delErr) throw new Error(delErr.message);
  await logAdmin(`Deleted campaign "${camp.name}"`, { campaignId: id });
  return { ok: true };
}

// ─────────────────────────────────────────────────────────────────────────────
// Packages
// ─────────────────────────────────────────────────────────────────────────────
async function savePackage(input) {
  const id = input.id && isUuid(input.id) ? input.id : null;
  const name = cleanString(input.name, 80);
  if (!name) throw Object.assign(new Error('Package name is required'), { status: 400 });
  const durationDays = Number(input.duration_days);
  if (!Number.isInteger(durationDays) || durationDays < 1 || durationDays > 365) {
    throw Object.assign(new Error('Duration must be between 1 and 365 days'), { status: 400 });
  }
  const priceKobo = Number(input.price_kobo);
  if (!Number.isFinite(priceKobo) || priceKobo < 0) {
    throw Object.assign(new Error('Price cannot be negative'), { status: 400 });
  }
  const slugBase = cleanString(input.slug, 60).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
    || name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  const row = {
    name,
    slug: slugBase,
    duration_days: durationDays,
    price_kobo: Math.round(priceKobo),
    active: input.active !== false,
    sort_order: Number.isFinite(Number(input.sort_order)) ? Math.trunc(Number(input.sort_order)) : 0,
  };

  if (id) {
    const { data, error } = await supabase.from('ad_packages').update(row).eq('id', id).select().single();
    if (error) throw new Error(error.message);
    return { ok: true, package: data };
  }
  const { data, error } = await supabase.from('ad_packages').insert(row).select().single();
  if (error) {
    if (error.code === '23505') throw Object.assign(new Error('A package with that name/slug already exists'), { status: 409 });
    throw new Error(error.message);
  }
  return { ok: true, package: data };
}

async function deletePackage(input) {
  if (!isUuid(input.id)) throw Object.assign(new Error('Invalid package id'), { status: 400 });
  const { error } = await supabase.from('ad_packages').delete().eq('id', input.id);
  if (error) throw new Error(error.message);
  return { ok: true };
}

// ─────────────────────────────────────────────────────────────────────────────
// Ad-free grants
// ─────────────────────────────────────────────────────────────────────────────
async function adminGrantAdFree(input, adminLabel) {
  const slug = cleanString(input.slug, 120);
  const days = Number(input.days);
  if (!slug) throw Object.assign(new Error('Business slug is required'), { status: 400 });
  if (!Number.isInteger(days) || days < 1 || days > 730) {
    throw Object.assign(new Error('Days must be between 1 and 730'), { status: 400 });
  }
  const method = input.method === 'offline' ? 'offline' : 'comp';
  const amountKobo = method === 'offline' ? Math.max(0, Math.round(Number(input.amount_kobo) || 0)) : 0;
  const note = cleanString(input.note, 500) || (method === 'offline' ? 'Offline payment recorded by admin' : 'Complimentary grant by admin');

  const result = await grantAdFree(supabase, {
    slug,
    status: method,
    method,
    durationDays: days,
    grantedBy: adminLabel,
    note,
    amountKobo,
  });
  await logAdmin(`Ad-free ${method} grant for ${slug} (${days}d)`, { slug, days, until: result.until });
  return { ok: true, ad_free_until: result.until, order: result.order };
}

async function adminRevokeAdFree(input, adminLabel) {
  const slug = cleanString(input.slug, 120);
  if (!slug) throw Object.assign(new Error('Business slug is required'), { status: 400 });
  const { data: biz, error } = await supabase.from('businesses').select('id, slug, ad_free_until').eq('slug', slug).maybeSingle();
  if (error) throw new Error(error.message);
  if (!biz) throw Object.assign(new Error('Business not found'), { status: 404 });

  const nowIso = new Date().toISOString();
  const { error: updErr } = await supabase.from('businesses').update({ ad_free_until: nowIso }).eq('id', biz.id);
  if (updErr) throw new Error(updErr.message);

  await supabase.from('ad_free_orders').insert({
    business_id: biz.id,
    business_slug: slug,
    product: 'ad_free',
    status: 'revoked',
    amount_kobo: 0,
    duration_days: 1,
    payment_method: 'comp',
    starts_at: nowIso,
    ends_at: nowIso,
    granted_by: adminLabel,
    note: cleanString(input.note, 500) || 'Revoked by admin',
    processed_at: nowIso,
  });

  await logAdmin(`Ad-free revoked for ${slug}`, { slug });
  return { ok: true, ad_free_until: nowIso };
}

// ─────────────────────────────────────────────────────────────────────────────
// Restrictions
// ─────────────────────────────────────────────────────────────────────────────
async function saveRestriction(input, adminLabel) {
  const type = cleanString(input.type, 20).toLowerCase();
  if (!['keyword', 'domain'].includes(type)) throw Object.assign(new Error('type must be keyword or domain'), { status: 400 });
  let value = cleanString(input.value, 200).toLowerCase();
  if (type === 'domain') {
    value = value.replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0];
    if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(value)) throw Object.assign(new Error('Enter a valid domain, e.g. example.com'), { status: 400 });
  }
  if (!value) throw Object.assign(new Error('Value is required'), { status: 400 });

  // Look up by (type, lower(value)) - the unique index is expression-based,
  // so PostgREST upsert(onConflict) cannot target it directly.
  const { data: rowsOfType, error: findErr } = await supabase
    .from('ad_restrictions')
    .select('id, value')
    .eq('type', type);
  if (findErr) throw new Error(findErr.message);
  const matched = (rowsOfType || []).find((r) => String(r.value || '').toLowerCase() === value);
  const targetId = matched && matched.id;

  if (targetId) {
    const { data: updated, error: updErr } = await supabase
      .from('ad_restrictions')
      .update({ active: input.active !== false, note: cleanString(input.note, 300) || null })
      .eq('id', targetId)
      .select()
      .single();
    if (updErr) throw new Error(updErr.message);
    return { ok: true, restriction: updated };
  }

  const { data, error } = await supabase
    .from('ad_restrictions')
    .insert({ type, value, active: input.active !== false, note: cleanString(input.note, 300) || null, created_by: adminLabel })
    .select()
    .single();
  if (error) {
    if (error.code === '23505') throw Object.assign(new Error('That restriction already exists'), { status: 409 });
    throw new Error(error.message);
  }
  return { ok: true, restriction: data };
}

async function deleteRestriction(input) {
  if (!isUuid(input.id)) throw Object.assign(new Error('Invalid restriction id'), { status: 400 });
  const { error } = await supabase.from('ad_restrictions').delete().eq('id', input.id);
  if (error) throw new Error(error.message);
  return { ok: true };
}

// ─────────────────────────────────────────────────────────────────────────────
// Handler
// ─────────────────────────────────────────────────────────────────────────────
exports.handler = async (event) => {
  const auth = verifyAdmin(event);
  if (!auth.valid) return reply(401, { error: 'Unauthorized' });

  const adminLabel = (auth.decoded && (auth.decoded.email || auth.decoded.username || auth.decoded.sub)) || 'admin';

  try {
    if (event.httpMethod === 'GET') {
      const params = event.queryStringParameters || {};
      const action = params.action || 'bootstrap';
      if (action === 'ad_free_lookup') return reply(200, await loadAdFreeLookup(params.slug));
      if (action === 'bootstrap') return reply(200, await loadBootstrap());
      return reply(400, { error: 'Unknown action' });
    }

    if (event.httpMethod !== 'POST') return reply(405, { error: 'Method not allowed' });

    if (!validateCsrf(event)) {
      return reply(403, { error: 'Invalid security token. Please refresh and try again.' });
    }

    let body;
    try {
      body = JSON.parse(event.body || '{}');
    } catch (_) {
      return reply(400, { error: 'Invalid JSON payload' });
    }
    const action = cleanString(body.action, 40);

    switch (action) {
      case 'save_campaign': {
        const result = await saveCampaign(body, adminLabel);
        return reply(result.ok === false && result.status ? result.status : 200, result);
      }
      case 'set_status': {
        const result = await setCampaignStatus(body, adminLabel);
        return reply(result.ok === false && result.status ? result.status : 200, result);
      }
      case 'delete_campaign': return reply(200, await deleteCampaign(body));
      case 'save_package': return reply(200, await savePackage(body));
      case 'delete_package': return reply(200, await deletePackage(body));
      case 'grant_ad_free': return reply(200, await adminGrantAdFree(body, adminLabel));
      case 'revoke_ad_free': return reply(200, await adminRevokeAdFree(body, adminLabel));
      case 'save_restriction': return reply(200, await saveRestriction(body, adminLabel));
      case 'delete_restriction': return reply(200, await deleteRestriction(body));
      default: return reply(400, { error: 'Unknown action' });
    }
  } catch (err) {
    const status = err && err.status ? err.status : 500;
    if (status >= 500) console.error('admin-ads error:', err.message);
    return reply(status, { error: err.message || 'Request failed' });
  }
};
