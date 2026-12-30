// netlify/functions/_utils/ad-utils.cjs
// Shared helpers for the Five9 local ad system (serving, tokens, validation).
const crypto = require('crypto');
const { NIGERIA_STATE_SET } = require('./nigeria-states.cjs');

const DEST_TYPES = ['website', 'whatsapp', 'phone', 'email', 'internal'];
const PAGE_TYPES = ['profile', 'property', 'booking'];
const DEVICE_TYPES = ['mobile', 'desktop', 'tablet'];
const PLACEMENTS = ['banner', 'sticky'];
const ROTATION_MS = 8000;
const POOL_LIMIT = 5;

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Max-Age': '86400',
};

function json(statusCode, body, headers = {}) {
  return {
    statusCode,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...headers,
    },
    body: JSON.stringify(body),
  };
}

function preflight() {
  return { statusCode: 204, headers: { ...CORS_HEADERS, 'Cache-Control': 'no-store' }, body: '' };
}

function parseBody(event) {
  if (!event || !event.body) return {};
  let raw = event.body;
  if (event.isBase64Encoded) {
    try { raw = Buffer.from(raw, 'base64').toString('utf8'); } catch (_) { return null; }
  }
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch (_) {
    return null;
  }
}

function clampInt(value, min, max, fallback = null) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.trunc(n)));
}

function asArray(value) {
  return Array.isArray(value) ? value : [];
}

function cleanString(value, max = 500) {
  if (value === null || value === undefined) return '';
  return String(value).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, max);
}

function isUuid(value) {
  return typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

// ─────────────────────────────────────────────────────────────────────────────
// Signed tokens (HMAC-SHA256, no external JWT dependency)
// ─────────────────────────────────────────────────────────────────────────────
function linkSecret() {
  const secret = process.env.AD_LINK_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error('AD_LINK_SECRET is not configured');
  }
  return secret;
}

function base64url(input) {
  return Buffer.from(input).toString('base64url');
}

function signToken(payload, ttlSeconds) {
  const now = Math.floor(Date.now() / 1000);
  const body = {
    ...payload,
    iat: now,
    exp: now + ttlSeconds,
    jti: crypto.randomBytes(9).toString('base64url'),
  };
  const data = base64url(JSON.stringify(body));
  const sig = crypto.createHmac('sha256', linkSecret()).update(data).digest('base64url');
  return `${data}.${sig}`;
}

function verifyToken(token) {
  if (typeof token !== 'string' || token.length < 10 || token.length > 2048) return null;
  const idx = token.indexOf('.');
  if (idx <= 0 || idx !== token.lastIndexOf('.')) return null;
  const data = token.slice(0, idx);
  const sig = token.slice(idx + 1);
  const expected = crypto.createHmac('sha256', linkSecret()).update(data).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  let payload;
  try {
    payload = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
  } catch (_) {
    return null;
  }
  if (!payload || typeof payload !== 'object') return null;
  if (typeof payload.exp !== 'number' || payload.exp < Math.floor(Date.now() / 1000)) return null;
  return payload;
}

// ─────────────────────────────────────────────────────────────────────────────
// Request context: device, daily-salted hashes (never store raw IPs)
// ─────────────────────────────────────────────────────────────────────────────
function getClientIp(event) {
  const headers = (event && event.headers) || {};
  const raw =
    headers['x-nf-client-connection-ip'] ||
    headers['x-forwarded-for'] ||
    headers['client-ip'] ||
    '';
  return String(raw).split(',')[0].trim().slice(0, 64);
}

function getDeviceType(event) {
  const ua = String((event && event.headers && event.headers['user-agent']) || '').toLowerCase();
  if (/ipad|tablet|playbook|silk/.test(ua)) return 'tablet';
  if (/android/.test(ua) && !/mobile/.test(ua)) return 'tablet';
  if (/mobi|iphone|ipod|windows phone/.test(ua)) return 'mobile';
  return 'desktop';
}

function utcDayString(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

function dailySalt(day = utcDayString()) {
  return crypto.createHmac('sha256', linkSecret()).update(`ad-salt:${day}`).digest('hex');
}

function hashVisitor(event, day = utcDayString()) {
  const ip = getClientIp(event) || 'unknown';
  const ua = String((event && event.headers && event.headers['user-agent']) || '').slice(0, 300);
  return crypto.createHmac('sha256', dailySalt(day)).update(`${ip}|${ua}`).digest('hex');
}

function hashIp(event, day = utcDayString()) {
  const ip = getClientIp(event) || 'unknown';
  return crypto.createHmac('sha256', dailySalt(day)).update(`ip:${ip}`).digest('hex');
}

// ─────────────────────────────────────────────────────────────────────────────
// WAT (UTC+1, no DST) helpers
// ─────────────────────────────────────────────────────────────────────────────
function watParts(date = new Date()) {
  const shifted = new Date(date.getTime() + 60 * 60 * 1000);
  return {
    day: shifted.getUTCDay(), // 0 = Sunday
    minute: shifted.getUTCHours() * 60 + shifted.getUTCMinutes(),
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Targeting
// ─────────────────────────────────────────────────────────────────────────────
function sanitizeTargeting(raw) {
  const t = raw && typeof raw === 'object' ? raw : {};
  const out = {
    business_types: [],
    states: [],
    cities: {},
    devices: [],
    days: [],
    start_minute: null,
    end_minute: null,
    pages: [],
  };

  const uniq = (arr) => [...new Set(arr)];

  out.business_types = uniq(
    asArray(t.business_types).map((v) => cleanString(v, 60)).filter(Boolean)
  );

  // States are canonical names; keep the official casing when recognised.
  const stateMap = new Map();
  asArray(t.states).forEach((s) => {
    const name = cleanString(s, 60);
    if (name && NIGERIA_STATE_SET.has(name.toLowerCase())) {
      stateMap.set(name.toLowerCase(), name);
    }
  });

  const rawCities = t.cities && typeof t.cities === 'object' && !Array.isArray(t.cities) ? t.cities : {};
  for (const [stateRaw, cityList] of Object.entries(rawCities)) {
    const key = cleanString(stateRaw, 60);
    if (!key) continue;
    if (!NIGERIA_STATE_SET.has(key.toLowerCase())) {
      throw new Error(`Unknown state in city targeting: ${key}`);
    }
    // Normalise key to canonical casing
    const canonicalState = [...stateMap.values()].find((v) => v.toLowerCase() === key.toLowerCase())
      || stateMap.get(key.toLowerCase())
      || key;
    const cities = uniq(asArray(cityList).map((c) => cleanString(c, 80)).filter(Boolean));
    if (cities.length) {
      out.cities[canonicalState] = cities;
      stateMap.set(canonicalState.toLowerCase(), canonicalState);
    }
  }
  out.states = [...stateMap.values()];

  out.devices = uniq(asArray(t.devices).map((v) => cleanString(v, 20).toLowerCase()).filter((v) => DEVICE_TYPES.includes(v)));
  out.days = uniq(asArray(t.days).map((d) => clampInt(d, 0, 6)).filter((d) => d !== null));
  out.start_minute = clampInt(t.start_minute, 0, 1439, null);
  out.end_minute = clampInt(t.end_minute, 0, 1439, null);
  out.pages = uniq(asArray(t.pages).map((v) => cleanString(v, 20).toLowerCase()).filter((v) => PAGE_TYPES.includes(v)));

  return out;
}

function matchesTargeting(targeting, ctx) {
  const t = targeting && typeof targeting === 'object' ? targeting : {};

  const types = asArray(t.business_types).filter(Boolean);
  if (types.length) {
    const bt = String(ctx.businessType || '').toLowerCase();
    if (!types.some((x) => String(x).toLowerCase() === bt)) return false;
  }

  const pages = asArray(t.pages).filter(Boolean);
  if (pages.length && ctx.page && !pages.includes(ctx.page)) return false;

  const states = asArray(t.states).filter(Boolean);
  const cities = t.cities && typeof t.cities === 'object' && !Array.isArray(t.cities) ? t.cities : {};
  const cityEntries = Object.entries(cities).filter(([, list]) => asArray(list).length > 0);

  if (cityEntries.length) {
    // At least one state is city-targeted. A business matches if its state+city is listed,
    // or its state is listed as state-only (i.e. in `states` but not a city-targeted state).
    const bState = String(ctx.state || '').toLowerCase();
    const bCity = String(ctx.city || '').toLowerCase();
    const cityStateKeys = new Set(cityEntries.map(([st]) => String(st).toLowerCase()));
    let ok = false;
    for (const [st, list] of cityEntries) {
      if (String(st).toLowerCase() !== bState) continue;
      if (asArray(list).some((c) => String(c).toLowerCase() === bCity)) { ok = true; break; }
    }
    if (!ok && states.length && states.some((s) => String(s).toLowerCase() === bState) && !cityStateKeys.has(bState)) {
      ok = true;
    }
    if (!ok) return false;
  } else if (states.length) {
    const bState = String(ctx.state || '').toLowerCase();
    if (!states.some((s) => String(s).toLowerCase() === bState)) return false;
  }

  const devices = asArray(t.devices).filter(Boolean);
  if (devices.length && !devices.includes(ctx.device)) return false;

  const days = asArray(t.days).map(Number).filter(Number.isInteger);
  const start = Number.isInteger(t.start_minute) ? t.start_minute : null;
  const end = Number.isInteger(t.end_minute) ? t.end_minute : null;
  if (days.length || start !== null || end !== null) {
    const { day, minute } = watParts();
    if (days.length && !days.includes(day)) return false;
    if (start !== null && end !== null) {
      if (start !== end) {
        if (start < end) {
          if (minute < start || minute >= end) return false;
        } else {
          // Overnight window, e.g. 22:00 → 02:00
          if (minute < start && minute >= end) return false;
        }
      }
    } else if (start !== null) {
      if (minute < start) return false;
    } else if (end !== null) {
      if (minute >= end) return false;
    }
  }

  return true;
}

// ─────────────────────────────────────────────────────────────────────────────
// Creative / destination validation
// ─────────────────────────────────────────────────────────────────────────────
function validateCreativeInput(input, { allowInternal = false, legacy = false } = {}) {
  const raw = input && typeof input === 'object' ? input : {};
  const title = cleanString(raw.title, 200);
  if (!title) throw new Error('Creative title is required');
  if (title.length > 60) throw new Error('Creative title must be 60 characters or fewer');

  const body = cleanString(raw.body, 500);
  if (body.length > 120) throw new Error('Creative body must be 120 characters or fewer');

  const ctaText = cleanString(raw.cta_text ?? raw.ctaText, 100) || 'Learn More';
  if (ctaText.length > 20) throw new Error('CTA text must be 20 characters or fewer');

  const mediaType = cleanString(raw.media_type ?? raw.mediaType, 20) || 'image';
  if (mediaType === 'video') throw new Error('Video creatives are not supported yet');
  if (!['image', 'none'].includes(mediaType)) throw new Error('Unsupported media type');

  let imageUrl = cleanString(raw.image_url ?? raw.imageUrl, 1000);
  if (imageUrl) {
    let u;
    try { u = new URL(imageUrl); } catch (_) { throw new Error('Creative image must be a valid URL'); }
    if (u.protocol !== 'https:') throw new Error('Creative image must use https://');
  }

  const destType = cleanString(raw.destination_type ?? raw.destinationType, 20).toLowerCase();
  if (!DEST_TYPES.includes(destType)) throw new Error('Unsupported destination type');
  if (destType === 'internal' && !allowInternal) {
    throw new Error('Internal Five9 links are only allowed for house campaigns');
  }

  let destination;
  if (legacy && destType === 'website') {
    // Legacy local_ads may contain http:// links; keep them only if they parse.
    destination = normalizeLegacyWebsite(raw.destination ?? raw.cta_url);
  } else {
    destination = normalizeDestination(destType, raw.destination ?? raw.cta_url ?? raw.ctaUrl);
  }

  return {
    title,
    body,
    cta_text: ctaText,
    image_url: imageUrl || null,
    media_type: mediaType,
    destination_type: destType,
    destination,
  };
}

function normalizeLegacyWebsite(value) {
  const v = cleanString(value, 1000);
  let u;
  try { u = new URL(v); } catch (_) { throw new Error('Destination must be a valid URL'); }
  if (!['http:', 'https:'].includes(u.protocol)) throw new Error('Destination must start with http(s)://');
  return u.toString();
}

function normalizeDestination(type, raw) {
  const value = cleanString(raw, 1000);
  if (!value) throw new Error('Destination is required');

  if (type === 'website') {
    let u;
    try { u = new URL(value); } catch (_) { throw new Error('Website URL must be a valid link'); }
    if (u.protocol !== 'https:') throw new Error('Website URL must start with https://');
    if (u.username || u.password) throw new Error('Website URL cannot contain credentials');
    return u.toString();
  }

  if (type === 'whatsapp') {
    let digits = '';
    const m = value.match(/wa\.me\/(\+?\d+)/i);
    if (m) digits = m[1].replace(/\D/g, '');
    else digits = value.replace(/\D/g, '');
    if (digits.startsWith('0')) digits = '234' + digits.slice(1);
    else if (/^[789]\d{9}$/.test(digits)) digits = '234' + digits; // 10-digit NG number
    if (!/^[1-9]\d{7,14}$/.test(digits)) throw new Error('WhatsApp number must be a valid international number');
    return digits;
  }

  if (type === 'phone') {
    let v = value.replace(/[^\d+]/g, '');
    if (v.startsWith('0')) v = '+234' + v.slice(1);
    else if (/^234\d{10}$/.test(v)) v = '+' + v;
    else if (/^[789]\d{9}$/.test(v)) v = '+234' + v;
    if (!/^\+[1-9]\d{7,14}$/.test(v)) throw new Error('Phone number must be a valid international number');
    return v;
  }

  if (type === 'email') {
    const e = value.toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e)) throw new Error('Email destination is not valid');
    return e;
  }

  if (type === 'internal') {
    if (!/^\/[A-Za-z0-9\-._~!$&'()*+,;=:@%/?#]*$/.test(value) || value.startsWith('//')) {
      throw new Error('Internal link must be a site-relative path such as /signup');
    }
    return value;
  }

  throw new Error('Unsupported destination type');
}

function getSiteUrl() {
  return (process.env.SITE_URL || process.env.URL || 'https://five9.com.ng').replace(/\/+$/, '');
}

function buildClickUrl(creative, campaign) {
  const type = creative.destination_type;
  const dest = String(creative.destination || '');

  if (type === 'website') {
    let u;
    try { u = new URL(dest); } catch (_) { return null; }
    if (u.protocol !== 'https:' && !(campaign && campaign.kind === 'legacy' && u.protocol === 'http:')) return null;
    try {
      u.searchParams.set('utm_source', 'five9');
      u.searchParams.set('utm_medium', 'ad');
      u.searchParams.set('utm_campaign', String(campaign.id));
      u.searchParams.set('utm_content', String(creative.id));
    } catch (_) { /* ignore */ }
    return u.toString();
  }
  if (type === 'whatsapp') {
    const digits = dest.replace(/\D/g, '');
    return /^\d{8,15}$/.test(digits) ? `https://wa.me/${digits}` : null;
  }
  if (type === 'phone') {
    return /^\+[1-9]\d{7,14}$/.test(dest) ? `tel:${dest}` : null;
  }
  if (type === 'email') {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(dest) ? `mailto:${dest}` : null;
  }
  if (type === 'internal') {
    // House promos always get internal links; legacy local_ads rows with
    // site-relative URLs are grandfathered so their click redirects keep working.
    if (!campaign || (campaign.kind !== 'house' && campaign.kind !== 'legacy')) return null;
    if (!/^\/[A-Za-z0-9\-._~!$&'()*+,;=:@%/?#]*$/.test(dest) || dest.startsWith('//')) return null;
    return getSiteUrl() + dest;
  }
  return null;
}

// ─────────────────────────────────────────────────────────────────────────────
// Restricted keyword / domain matching (admin-owned moderation policy)
// ─────────────────────────────────────────────────────────────────────────────
function domainOf(url) {
  try { return new URL(url).hostname.toLowerCase().replace(/^www\./, ''); } catch (_) { return ''; }
}

function findRestrictionMatches({ name = '', creative = {} }, restrictions = []) {
  const matches = [];
  const text = `${name} ${creative.title || ''} ${creative.body || ''} ${creative.cta_text || ''}`.toLowerCase();
  const host = domainOf(creative.destination || '');
  for (const r of restrictions) {
    if (!r || r.active === false) continue;
    const value = String(r.value || '').trim().toLowerCase();
    if (!value) continue;
    if (r.type === 'keyword') {
      // word-ish boundary check so "bet" doesn't match "better"
      const escaped = value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re = new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, 'i');
      if (re.test(text)) matches.push({ type: 'keyword', value: r.value });
    } else if (r.type === 'domain') {
      const d = value.replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0];
      if (d && host && (host === d || host.endsWith('.' + d))) {
        matches.push({ type: 'domain', value: r.value });
      }
    }
  }
  return matches;
}

module.exports = {
  DEST_TYPES,
  PAGE_TYPES,
  DEVICE_TYPES,
  PLACEMENTS,
  ROTATION_MS,
  POOL_LIMIT,
  CORS_HEADERS,
  json,
  preflight,
  parseBody,
  clampInt,
  asArray,
  cleanString,
  isUuid,
  signToken,
  verifyToken,
  getClientIp,
  getDeviceType,
  utcDayString,
  dailySalt,
  hashVisitor,
  hashIp,
  watParts,
  sanitizeTargeting,
  matchesTargeting,
  validateCreativeInput,
  normalizeDestination,
  normalizeLegacyWebsite,
  buildClickUrl,
  getSiteUrl,
  findRestrictionMatches,
  domainOf,
};