// netlify/functions/save-business.cjs
const { createClient } = require('@supabase/supabase-js');
const bcrypt = require('bcryptjs');
const xss = require('xss');
const cookie = require('cookie');
const jwt = require('jsonwebtoken');
const { validateCsrf } = require('./_utils/csrf');

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

// ─── SANITISATION ───
function sanitizeDeep(input) {
  if (typeof input === 'string') {
    return xss(input, {
      whiteList: [],
      stripIgnoreTag: true,
      stripIgnoreTagBody: ['script', 'style'],
    });
  }
  if (Array.isArray(input)) {
    return input.map(sanitizeDeep);
  }
  if (input && typeof input === 'object') {
    const result = {};
    for (const [key, value] of Object.entries(input)) {
      result[key] = sanitizeDeep(value);
    }
    return result;
  }
  return input;
}

// ─── FEATURE FLAG MATRIX ────────────────────────────────────────
// Maps every business type to its default feature flags at signup.
//
// Long forms are the CANONICAL values - they're what the signup
// dropdown submits, what the admin dashboard stores, and what
// every other file in the codebase checks against.
//
// Legacy short forms ('Skin Care', 'Restaurant', 'Auto', 'Fashion')
// are kept here so that:
//   • any existing DB row that still has a short form gets the right
//     flags if it's ever re-saved through this function
//   • an admin session with a stale form open doesn't silently write
//     the wrong flags
//
// Once the DB migration below has been run and the admin Settings
// tab has been re-saved, the four legacy entries can be deleted.
//
// SQL migration (run once):
//   UPDATE businesses SET business_type = 'Skin Care / Facialist'
//     WHERE business_type = 'Skin Care';
//   UPDATE businesses SET business_type = 'Restaurant / Food'
//     WHERE business_type = 'Restaurant';
//   UPDATE businesses SET business_type = 'Auto Dealer / Rental'
//     WHERE business_type = 'Auto';
//   UPDATE businesses SET business_type = 'Fashion / Boutique'
//     WHERE business_type = 'Fashion';
// ────────────────────────────────────────────────────────────────
const FEATURE_MATRIX = {
  // ─── Beauty / Personal Care (services + products) ───
  'Lash Artist':               { services_enabled: true,  products_enabled: true,  cars_enabled: false, food_enabled: false, properties_enabled: false, estates_enabled: false },
  'Hair Stylist':              { services_enabled: true,  products_enabled: true,  cars_enabled: false, food_enabled: false, properties_enabled: false, estates_enabled: false },
  'Makeup Artist':             { services_enabled: true,  products_enabled: true,  cars_enabled: false, food_enabled: false, properties_enabled: false, estates_enabled: false },
  'Nail Technician':           { services_enabled: true,  products_enabled: true,  cars_enabled: false, food_enabled: false, properties_enabled: false, estates_enabled: false },
  'Skin Care / Facialist':     { services_enabled: true,  products_enabled: true,  cars_enabled: false, food_enabled: false, properties_enabled: false, estates_enabled: false },

  // ─── Fashion / Retail (services + products) ───
  'Fashion / Boutique':        { services_enabled: true,  products_enabled: true,  cars_enabled: false, food_enabled: false, properties_enabled: false, estates_enabled: false },

  // ─── Services-only ───
  'Cleaner':                   { services_enabled: true,  products_enabled: false, cars_enabled: false, food_enabled: false, properties_enabled: false, estates_enabled: false },
  'Tutor':                     { services_enabled: true,  products_enabled: false, cars_enabled: false, food_enabled: false, properties_enabled: false, estates_enabled: false },

  // ─── Food (menu only) ───
  'Restaurant / Food':         { services_enabled: false, products_enabled: false, cars_enabled: false, food_enabled: true,  properties_enabled: false, estates_enabled: false },

  // ─── Auto (vehicles only) ───
  'Auto Dealer / Rental':      { services_enabled: false, products_enabled: false, cars_enabled: true,  food_enabled: false, properties_enabled: false, estates_enabled: false },

  // ─── Property (properties + estates) ───
  'Real Estate':               { services_enabled: false, products_enabled: false, cars_enabled: false, food_enabled: false, properties_enabled: true,  estates_enabled: true },
  'Shortlet':                  { services_enabled: false, products_enabled: false, cars_enabled: false, food_enabled: false, properties_enabled: true,  estates_enabled: true },

  // ─── Catch-all ───
  'Other':                     { services_enabled: true,  products_enabled: true,  cars_enabled: false, food_enabled: false, properties_enabled: false, estates_enabled: false },

  // ─── LEGACY SHORT FORMS (backward compat) ───
  'Fashion':                   { services_enabled: true,  products_enabled: true,  cars_enabled: false, food_enabled: false, properties_enabled: false, estates_enabled: false },
  'Skin Care':                 { services_enabled: true,  products_enabled: true,  cars_enabled: false, food_enabled: false, properties_enabled: false, estates_enabled: false },
  'Restaurant':                { services_enabled: false, products_enabled: false, cars_enabled: false, food_enabled: true,  properties_enabled: false, estates_enabled: false },
  'Auto':                      { services_enabled: false, products_enabled: false, cars_enabled: true,  food_enabled: false, properties_enabled: false, estates_enabled: false },
};

const DEFAULT_FEATURES = {
  services_enabled: true,
  products_enabled: true,
  cars_enabled: false,
  food_enabled: false,
  properties_enabled: false,
  estates_enabled: false,
};

function getFeaturesForType(type) {
  if (!type) return DEFAULT_FEATURES;
  return FEATURE_MATRIX[type] || DEFAULT_FEATURES;
}

// ─── VERIFY A PAYSTACK REFERENCE (used to anchor signup subscription window) ───
// Returns { paidAt: Date, amount: number } if the reference is a successful
// payment matching the expected slug, or null otherwise. Never throws.
//
// NOTE: With free signup, this function is no longer called from the signup
// path. It remains here for future use (e.g. if a hybrid "premium signup"
// flow is added later). Safe to leave in place.
async function verifySignupPayment(reference, expectedSlug) {
  if (!reference) return null;
  const secretKey = process.env.PAYSTACK_SECRET_KEY;
  if (!secretKey) {
    console.warn('⚠️ PAYSTACK_SECRET_KEY not set; cannot verify payment reference.');
    return null;
  }
  try {
    const res = await fetch(
      `https://api.paystack.co/transaction/verify/${reference}`,
      { headers: { Authorization: `Bearer ${secretKey}` } }
    );
    const data = await res.json();

    if (!data.status || data.data?.status !== 'success') {
      console.warn(`⚠️ Reference ${reference} not successful: ${data.message || data.data?.gateway_response || 'unknown'}`);
      return null;
    }

    // Guard against a malicious / stale reference pointing at a different business
    const refSlug = data.data?.metadata?.slug;
    if (expectedSlug && refSlug && refSlug !== expectedSlug) {
      console.warn(`⚠️ Reference ${reference} slug mismatch: metadata says "${refSlug}", expected "${expectedSlug}"`);
      return null;
    }

    return {
      paidAt: new Date(data.data.paid_at || Date.now()),
      amount: data.data.amount,
    };
  } catch (err) {
    console.error('verifySignupPayment failed:', err.message);
    return null;
  }
}

// ─── CATALOGUE ITEM SCHEMA ───────────────────────────────────────
// Explicit per-table column whitelists. Previously the whitelist was derived
// from an existing row, which meant a table with zero rows allowed arbitrary
// column names (snake_cased) straight into the insert.
class ValidationError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ValidationError';
    this.isValidationError = true;
  }
}

const ITEM_SPECS = {
  services: {
    table: 'business_services',
    idField: 'service_id',
    label: 'Service',
    columns: ['name', 'duration', 'price', 'image', 'images', 'show_details', 'description', 'sort_order', 'discount_enabled', 'discount_price', 'inspection_required', 'inspection_fee'],
  },
  products: {
    table: 'business_products',
    idField: 'product_id',
    label: 'Product',
    columns: ['name', 'price', 'image', 'images', 'sizes', 'colors', 'layout', 'show_details', 'description', 'sort_order', 'product_code', 'discount_enabled', 'discount_price'],
  },
  cars: {
    table: 'business_cars',
    idField: 'car_id',
    label: 'Vehicle',
    columns: ['type', 'name', 'year', 'price', 'mileage', 'transmission', 'fuel', 'description', 'image', 'images', 'sort_order'],
  },
  food: {
    table: 'business_food',
    idField: 'food_id',
    label: 'Menu item',
    columns: ['name', 'price', 'image', 'images', 'description', 'addons', 'sort_order'],
  },
  properties: {
    table: 'business_properties',
    idField: 'property_id',
    label: 'Property',
    columns: ['name', 'type', 'price', 'location', 'bedrooms', 'bathrooms', 'description', 'images', 'sort_order', 'amenities'],
  },
  estates: {
    table: 'business_estates',
    idField: 'estate_id',
    label: 'Estate',
    columns: ['name', 'tagline', 'location', 'description', 'hero_image', 'images', 'price_range', 'total_units', 'available_units', 'completion_date', 'amenities', 'unit_types', 'featured', 'sort_order'],
  },
};

const COLUMN_RULES = {
  name: { type: 'text', max: 200 },
  tagline: { type: 'text', max: 300 },
  location: { type: 'text', max: 300 },
  description: { type: 'text', max: 5000 },
  duration: { type: 'text', max: 60 },
  layout: { type: 'text', max: 40 },
  product_code: { type: 'text', max: 80 },
  mileage: { type: 'text', max: 60 },
  transmission: { type: 'text', max: 60 },
  fuel: { type: 'text', max: 60 },
  completion_date: { type: 'text', max: 60 },
  bedrooms: { type: 'text', max: 40 },
  bathrooms: { type: 'text', max: 40 },
  type: { type: 'text', max: 40 },
  image: { type: 'text', max: 2000 },
  hero_image: { type: 'text', max: 2000 },
  price: { type: 'money' },
  discount_price: { type: 'money' },
  inspection_fee: { type: 'money' },
  discount_enabled: { type: 'bool' },
  show_details: { type: 'bool' },
  inspection_required: { type: 'bool' },
  featured: { type: 'bool' },
  sort_order: { type: 'int' },
  year: { type: 'int' },
  total_units: { type: 'int' },
  available_units: { type: 'int' },
  images: { type: 'stringArray', maxItems: 20, maxLen: 2000 },
  sizes: { type: 'stringArray', maxItems: 50, maxLen: 100 },
  colors: { type: 'stringArray', maxItems: 50, maxLen: 100 },
  amenities: { type: 'stringArray', maxItems: 100, maxLen: 200 },
  addons: { type: 'addons' },
  unit_types: { type: 'plainArray', maxItems: 30 },
  price_range: { type: 'priceRange' },
};

const MAX_MONEY = 1e12;
const MAX_ITEMS_PER_BUSINESS = 500;

function camelize(snake) {
  return snake.replace(/_([a-z])/g, (_, c) => c.toUpperCase());
}

function readColumn(raw, column) {
  if (Object.prototype.hasOwnProperty.call(raw, column)) return raw[column];
  const camel = camelize(column);
  if (Object.prototype.hasOwnProperty.call(raw, camel)) return raw[camel];
  return undefined;
}

function parseMoney(value, label) {
  if (value === undefined || value === null || value === '') return 0;
  if (typeof value === 'boolean') throw new ValidationError(`${label} must be a valid number.`);
  const n = typeof value === 'number' ? value : Number(String(value).replace(/,/g, '').trim());
  if (!Number.isFinite(n) || n < 0 || n > MAX_MONEY) {
    throw new ValidationError(`${label} must be a positive number.`);
  }
  return Math.round(n * 100) / 100;
}

function parseBool(value) {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  if (typeof value === 'string') return value === 'true' || value === '1';
  return false;
}

function parseIntValue(value) {
  if (value === undefined || value === null || value === '') return 0;
  const n = typeof value === 'number' ? value : Number(String(value).replace(/,/g, '').trim());
  if (!Number.isFinite(n)) return 0;
  return Math.trunc(n);
}

function parseStringArray(value, maxItems, maxLen) {
  if (!Array.isArray(value)) return [];
  return value
    .filter((v) => typeof v === 'string')
    .map((v) => v.trim())
    .filter(Boolean)
    .slice(0, maxItems)
    .map((v) => (v.length > maxLen ? v.slice(0, maxLen) : v));
}

function parseAddons(value, label) {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) throw new ValidationError(`${label} add-ons are invalid.`);
  if (value.length > 30) throw new ValidationError(`${label} has too many add-on groups.`);
  return value.map((group) => {
    if (!group || typeof group !== 'object' || Array.isArray(group)) {
      throw new ValidationError(`${label} add-ons are invalid.`);
    }
    const optionsRaw = Array.isArray(group.options) ? group.options.slice(0, 50) : [];
    const options = [];
    for (const opt of optionsRaw) {
      if (!opt || typeof opt !== 'object' || Array.isArray(opt)) continue;
      const name = String(opt.name || '').trim().slice(0, 120);
      if (!name) continue;
      const price = parseMoney(opt.price, `${label} add-on price`);
      const cleanOpt = { name, price };
      if (opt.id !== undefined && opt.id !== null) cleanOpt.id = String(opt.id).slice(0, 80);
      options.push(cleanOpt);
    }
    return {
      id: String(group.id || '').slice(0, 80),
      label: String(group.label || '').trim().slice(0, 120),
      type: group.type === 'multi' || group.type === 'multiple' || group.type === 'single' ? group.type : 'single',
      options,
    };
  });
}

function parsePriceRange(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return { min: 0, max: 0 };
  }
  return {
    min: parseMoney(value.min, 'Price range minimum'),
    max: parseMoney(value.max, 'Price range maximum'),
  };
}

function normalizeColumnValue(column, rawValue, label) {
  const rule = COLUMN_RULES[column];
  if (!rule) return undefined;

  switch (rule.type) {
    case 'text': {
      if (rawValue === undefined || rawValue === null) return '';
      if (typeof rawValue !== 'string' && typeof rawValue !== 'number') {
        throw new ValidationError(`${label} has an invalid ${column.replace(/_/g, ' ')}.`);
      }
      let s = String(rawValue).trim();
      if (s.length > rule.max) {
        if (column === 'name' || column === 'image' || column === 'hero_image') {
          throw new ValidationError(`${label} ${column.replace(/_/g, ' ')} is too long.`);
        }
        s = s.slice(0, rule.max);
      }
      return s;
    }
    case 'money':
      return parseMoney(rawValue, `${label} ${column.replace(/_/g, ' ')}`);
    case 'bool':
      return parseBool(rawValue);
    case 'int':
      return parseIntValue(rawValue);
    case 'stringArray':
      return parseStringArray(rawValue, rule.maxItems, rule.maxLen);
    case 'plainArray':
      if (!Array.isArray(rawValue)) return [];
      return rawValue.slice(0, rule.maxItems);
    case 'addons':
      return parseAddons(rawValue, label);
    case 'priceRange':
      return parsePriceRange(rawValue);
    default:
      return undefined;
  }
}

function normalizeItems(kind, items) {
  const spec = ITEM_SPECS[kind];
  if (!spec) throw new ValidationError('Unknown item type.');
  if (!Array.isArray(items)) throw new ValidationError(`${spec.label}s must be a list.`);
  if (items.length > MAX_ITEMS_PER_BUSINESS) {
    throw new ValidationError(`Too many ${spec.label.toLowerCase()}s.`);
  }

  const seenIds = new Set();
  const rows = [];

  items.forEach((raw, index) => {
    const position = index + 1;
    const baseLabel = `${spec.label} ${position}`;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      throw new ValidationError(`${baseLabel} is invalid.`);
    }

    const rawId = raw.id !== undefined ? raw.id : raw[spec.idField];
    if (typeof rawId !== 'string' && typeof rawId !== 'number') {
      throw new ValidationError(`${baseLabel} is missing an ID.`);
    }
    const id = String(rawId).trim();
    if (!id || id.length > 120 || !/^[A-Za-z0-9._:-]+$/.test(id)) {
      throw new ValidationError(`${baseLabel} has an invalid ID.`);
    }
    if (seenIds.has(id)) {
      throw new ValidationError(`${spec.label} IDs must be unique.`);
    }
    seenIds.add(id);

    // Only columns the client actually sent are included, so fields that are
    // not exposed in the dashboard (sort_order, inspection_fee, amenities on
    // properties, etc.) keep their stored values instead of being reset.
    const row = { [spec.idField]: id };
    for (const column of spec.columns) {
      const rawValue = readColumn(raw, column);
      if (rawValue === undefined) continue;
      row[column] = normalizeColumnValue(column, rawValue, baseLabel);
    }

    if (!row.name) {
      throw new ValidationError(`${baseLabel} needs a name.`);
    }
    if (kind === 'cars') {
      if (row.type !== undefined && row.type !== 'rent' && row.type !== 'sale') {
        throw new ValidationError(`${baseLabel} must be a rental or a sale.`);
      }
      if (row.year === 0) row.year = new Date().getFullYear();
    }
    if (kind === 'products' || kind === 'services') {
      if (row.discount_enabled && row.discount_price === 0) {
        // A discount flag with no discount price is a no-op; keep it disabled.
        row.discount_enabled = false;
      }
    }

    rows.push(row);
  });

  return rows;
}

// ─── HELPERS FOR GRANULAR SYNC ───
function deepEqual(a, b) {
  if (a === b) return true;
  if (a === null || b === null) return false;
  if (typeof a !== typeof b) return false;
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i += 1) {
      if (!deepEqual(a[i], b[i])) return false;
    }
    return true;
  }
  if (typeof a === 'object') {
    const aKeys = Object.keys(a);
    const bKeys = Object.keys(b);
    if (aKeys.length !== bKeys.length) return false;
    for (const key of aKeys) {
      if (!Object.prototype.hasOwnProperty.call(b, key)) return false;
      if (!deepEqual(a[key], b[key])) return false;
    }
    return true;
  }
  return false;
}

async function syncItems(kind, businessId, rows) {
  const spec = ITEM_SPECS[kind];
  if (!spec || !Array.isArray(rows)) return;

  const { table, idField } = spec;

  const { data: existing, error } = await supabase
    .from(table)
    .select('*')
    .eq('business_id', businessId);

  if (error) {
    throw new Error(`Could not load ${table}: ${error.message}`);
  }

  const existingMap = new Map((existing || []).map((item) => [item[idField], item]));
  const newMap = new Map(rows.map((row) => [row[idField], row]));

  // Upsert first, delete last. A failed insert/update must not leave the
  // business with items that were already deleted.
  for (const [id, row] of newMap) {
    const dbRow = { ...row, business_id: businessId };
    const existingItem = existingMap.get(id);

    if (existingItem) {
      const diff = {};
      for (const column of spec.columns) {
        if (!Object.prototype.hasOwnProperty.call(row, column)) continue;
        if (!deepEqual(existingItem[column], row[column])) {
          diff[column] = row[column];
        }
      }
      if (Object.keys(diff).length > 0) {
        const { error: updErr } = await supabase
          .from(table)
          .update(diff)
          .eq('business_id', businessId)
          .eq(idField, id);
        if (updErr) {
          console.error(`Update error ${table}:`, updErr);
          throw new Error(`Could not save ${spec.label.toLowerCase()} "${row.name}": ${updErr.message}`);
        }
        console.log(`Updated ${table} ${idField}: ${id} (fields: ${Object.keys(diff).join(', ')})`);
      }
    } else {
      const { error: insErr } = await supabase.from(table).insert(dbRow);
      if (insErr) {
        console.error(`Insert error ${table}:`, insErr);
        throw new Error(`Could not save ${spec.label.toLowerCase()} "${row.name}": ${insErr.message}`);
      }
      console.log(`Inserted ${table} ${idField}: ${id}`);
    }
  }

  for (const [id] of existingMap) {
    if (!newMap.has(id)) {
      const { error: delErr } = await supabase
        .from(table)
        .delete()
        .eq('business_id', businessId)
        .eq(idField, id);
      if (delErr) {
        console.error(`Delete error ${table}:`, delErr);
        throw new Error(`Could not remove ${spec.label.toLowerCase()}: ${delErr.message}`);
      }
      console.log(`Deleted ${table} ${idField}: ${id}`);
    }
  }
}

// ─── PLAN / LIMIT HELPERS ───
function getProductLimit(bizRow) {
  const n = Number(bizRow?.product_limit);
  if (Number.isFinite(n) && n > 0) return Math.trunc(n);
  return 5;
}

function hasActiveSubscription(bizRow) {
  if (!bizRow?.subscription_ends_at) return false;
  const t = new Date(bizRow.subscription_ends_at).getTime();
  return Number.isFinite(t) && t > Date.now();
}

async function countExistingItems(table, businessId) {
  const { count, error } = await supabase
    .from(table)
    .select('id', { count: 'exact', head: true })
    .eq('business_id', businessId);
  if (error) throw new Error(`Could not check existing items: ${error.message}`);
  return count || 0;
}

// ─── HANDLER ───
exports.handler = async function (event) {
  console.log('=== SAVE-BUSINESS ===');

  try {
    // ─── CSRF PROTECTION (always required) ───
    if (!validateCsrf(event)) {
      console.warn('CSRF validation failed');
      return {
        statusCode: 403,
        body: JSON.stringify({ error: 'Invalid security token. Please refresh and try again.' }),
      };
    }

    // ─── Parse and sanitise full payload ───
    let d = JSON.parse(event.body);
    d = sanitizeDeep(d);

    const { slug, paymentReference } = d;
    if (!slug) {
      return { statusCode: 400, body: JSON.stringify({ error: 'Missing slug' }) };
    }

    // ─── Fetch existing business first ───
    const { data: existingBiz, error: fetchError } = await supabase
      .from('businesses')
      .select('*')
      .eq('slug', slug)
      .single();

    if (fetchError && fetchError.code !== 'PGRST116') {
      console.error('Fetch error:', fetchError);
      return { statusCode: 500, body: JSON.stringify({ error: fetchError.message }) };
    }

    const isNew = !existingBiz;

    if (isNew) {
      if (typeof slug !== 'string' || !/^[a-z0-9][a-z0-9-]{0,58}[a-z0-9]$/.test(slug)) {
        return { statusCode: 400, body: JSON.stringify({ error: 'Invalid business slug.' }) };
      }
      const newName = typeof d.name === 'string' ? d.name.trim() : '';
      if (!newName || newName.length > 120) {
        return { statusCode: 400, body: JSON.stringify({ error: 'Business name is required.' }) };
      }
    }

    // ─── JWT AUTHENTICATION (only for existing businesses) ───
    if (!isNew) {
      const cookies = cookie.parse(event.headers.cookie || '');
      const token = cookies.dashboard_token;
      if (!token) {
        console.warn('Missing dashboard JWT for existing business');
        return {
          statusCode: 401,
          body: JSON.stringify({ error: 'Unauthorized: No session token provided.' }),
        };
      }

      const JWT_SECRET = process.env.JWT_SECRET;
      if (!JWT_SECRET) {
        console.error('JWT_SECRET not set in environment');
        return {
          statusCode: 500,
          body: JSON.stringify({ error: 'Server misconfiguration.' }),
        };
      }

      let decoded;
      try {
        decoded = jwt.verify(token, JWT_SECRET);
      } catch (err) {
        console.warn('JWT verification failed:', err.message);
        return {
          statusCode: 401,
          body: JSON.stringify({ error: 'Invalid or expired session. Please log in again.' }),
        };
      }

      if (decoded.slug !== slug) {
        console.warn(`JWT slug mismatch: ${decoded.slug} vs ${slug}`);
        return {
          statusCode: 403,
          body: JSON.stringify({ error: 'Forbidden: You do not have permission to modify this business.' }),
        };
      }
    }

    // ─── Validate + normalise item arrays up-front ───
    // Any validation failure rejects the whole save before the business row
    // is touched, so a bad item can never leave a half-saved dashboard.
    const normalizedItems = {};
    try {
      for (const kind of Object.keys(ITEM_SPECS)) {
        if (d[kind] !== undefined) {
          normalizedItems[kind] = normalizeItems(kind, d[kind]);
        }
      }
    } catch (err) {
      if (err && err.isValidationError) {
        return { statusCode: 400, body: JSON.stringify({ error: err.message }) };
      }
      throw err;
    }

    // ─── PLAN LIMITS (server-side mirror of the dashboard caps) ───
    // Free-tier businesses are limited to `product_limit` products and
    // services. Businesses already above the cap (legacy rows) can keep
    // saving, but cannot grow further.
    if (!isNew && !hasActiveSubscription(existingBiz)) {
      const limit = getProductLimit(existingBiz);
      for (const [kind, table] of [['products', 'business_products'], ['services', 'business_services']]) {
        const rows = normalizedItems[kind];
        if (rows && rows.length > limit) {
          const existingCount = await countExistingItems(table, existingBiz.id);
          if (rows.length > existingCount) {
            const noun = kind === 'products' ? 'products' : 'services';
            return {
              statusCode: 400,
              body: JSON.stringify({
                error: `Your free plan includes up to ${limit} ${noun}. Upgrade to add more.`,
              }),
            };
          }
        }
      }
    }

    // ─── Build business payload ───
    let bizPayload = {};
    const allowedFields = [
      'name', 'logo', 'tagline', 'bio', 'phone', 'whatsapp', 'email',
      'location', 'state', 'city', 'lat', 'lng', 'hours', 'accent', 'theme',
      'template',
      'google_maps_claimed', 'hero', 'hero_slides', 'team',
      'calendar_id', 'account_name', 'account_number',
      'settlement_bank', 'business_type',
      'services_enabled', 'products_enabled', 'cars_enabled',
      'food_enabled', 'properties_enabled', 'estates_enabled',
      'socials', 'gallery', 'security_code', 'security_question_1',
      'security_answer_1', 'security_question_2', 'security_answer_2',
      'stats',
    ];
    // Admin-only columns intentionally NOT writable here: active, ads_enabled,
    // ad_free_until, custom_domain, custom_domain_*, product_limit,
    // subscription_ends_at, affiliate_* , referral_count.
    // `subaccount_code` is accepted on INSERT only (signup payout setup).
    const insertOnlyFields = ['subaccount_code'];

    if (d.state !== undefined) {
      const st = d.state === null ? '' : String(d.state).trim();
      if (st && st.length > 60) {
        return { statusCode: 400, body: JSON.stringify({ error: 'State name is too long.' }) };
      }
      d.state = st || null;
    }
    if (d.city !== undefined) {
      const ct = d.city === null ? '' : String(d.city).trim();
      if (ct && ct.length > 80) {
        return { statusCode: 400, body: JSON.stringify({ error: 'City name is too long.' }) };
      }
      d.city = ct || null;
    }

    if (isNew) {
      // ─── NEW BUSINESS ───
      const businessType = d.businessType || d.business_type || '';
      const derived = getFeaturesForType(businessType);

      for (const field of allowedFields) {
        if (d[field] !== undefined) {
          bizPayload[field] = d[field];
        }
      }
      for (const field of insertOnlyFields) {
        if (d[field] !== undefined) {
          bizPayload[field] = d[field];
        }
      }

      // Ensure required fields for new business. Ads are on by default;
      // ad-free time is only ever granted by admin or a Paystack purchase.
      bizPayload.slug = d.slug;
      bizPayload.active = true;
      bizPayload.ads_enabled = true;

      // ─── FREE TIER: NO SUBSCRIPTION WINDOW ───
      // Signup is now free. New businesses start with
      // `subscription_ends_at = NULL`, which means free tier.
      // They upgrade by paying ₦2,500/month via the dashboard.
      //
      // Old behaviour anchored a 30-day window to the Paystack
      // reference's paid_at. That path is retired - the signup
      // flow no longer goes through Paystack at all.
      //
      // The `subscription_ends_at IS NULL` check is what
      // `check-expired-subscriptions.cjs` uses to skip free-tier
      // rows. See that file's comment for why it matters.
      bizPayload.subscription_ends_at = null;
      bizPayload.product_limit = 5; // free tier cap
      console.log(`✅ New business ${slug} created on FREE tier (5 product cap)`);

      // Apply derived feature flags if not explicitly set
      if (bizPayload.services_enabled === undefined) bizPayload.services_enabled = derived.services_enabled;
      if (bizPayload.products_enabled === undefined) bizPayload.products_enabled = derived.products_enabled;
      if (bizPayload.cars_enabled === undefined) bizPayload.cars_enabled = derived.cars_enabled;
      if (bizPayload.food_enabled === undefined) bizPayload.food_enabled = derived.food_enabled;
      if (bizPayload.properties_enabled === undefined) bizPayload.properties_enabled = derived.properties_enabled;
      if (bizPayload.estates_enabled === undefined) bizPayload.estates_enabled = derived.estates_enabled;

      // Security hashing
      if (bizPayload.security_code) {
        bizPayload.security_code_hash = bcrypt.hashSync(bizPayload.security_code, 10);
        delete bizPayload.security_code;
      }
      if (bizPayload.security_answer_1) {
        const trimmed = bizPayload.security_answer_1.toLowerCase().trim();
        bizPayload.security_answer_1 = trimmed;
        bizPayload.security_answer_1_hash = bcrypt.hashSync(trimmed, 10);
      }
      if (bizPayload.security_answer_2) {
        const trimmed = bizPayload.security_answer_2.toLowerCase().trim();
        bizPayload.security_answer_2 = trimmed;
        bizPayload.security_answer_2_hash = bcrypt.hashSync(trimmed, 10);
      }

      // ─── AFFILIATE REFERRAL ───
      if (d.referredBy && d.referredBy.startsWith('aff_')) {
        bizPayload.referred_by_affiliate = d.referredBy;
        bizPayload.affiliate_bounty_paid = true;
        bizPayload.affiliate_commission_month = 1;
        console.log(`✅ Affiliate referral recorded for ${slug}: ${d.referredBy} (month set to 1; month‑1 already paid via split)`);
      }

      if (bizPayload.security_code_hash) delete bizPayload.security_code;
      if (bizPayload.security_answer_1_hash) delete bizPayload.security_answer_1;
      if (bizPayload.security_answer_2_hash) delete bizPayload.security_answer_2;

    } else {
      // ─── EXISTING BUSINESS – only changed fields ───
      for (const field of allowedFields) {
        if (d[field] !== undefined && d[field] !== existingBiz[field]) {
          let value = d[field];

          if (field === 'security_code' && value) {
            bizPayload.security_code_hash = bcrypt.hashSync(value, 10);
            bizPayload.security_code = null;
          } else if (field === 'security_answer_1' && value) {
            const trimmed = value.toLowerCase().trim();
            bizPayload.security_answer_1_hash = bcrypt.hashSync(trimmed, 10);
            bizPayload.security_answer_1 = null;
          } else if (field === 'security_answer_2' && value) {
            const trimmed = value.toLowerCase().trim();
            bizPayload.security_answer_2_hash = bcrypt.hashSync(trimmed, 10);
            bizPayload.security_answer_2 = null;
          } else {
            bizPayload[field] = value;
          }
        }
      }

      for (const key of Object.keys(bizPayload)) {
        if (bizPayload[key] === undefined) {
          delete bizPayload[key];
        }
      }
    }

    // ─── Insert or update business ───
    let businessId;
    if (isNew) {
      const { data: newRow, error: insertErr } = await supabase
        .from('businesses')
        .insert(bizPayload)
        .select()
        .single();

      if (insertErr) {
        console.error('Insert error:', insertErr);
        if (insertErr.code === '23505') {
          if (insertErr.message && insertErr.message.includes('custom_domain')) {
            return {
              statusCode: 409,
              body: JSON.stringify({ error: 'This custom domain is already taken by another business. Please choose a different domain.' }),
            };
          }
          return {
            statusCode: 409,
            body: JSON.stringify({ error: 'A business with this slug or custom domain already exists. Please use a different one.' }),
          };
        }
        throw insertErr;
      }
      businessId = newRow.id;
      console.log(`✅ New business created: ${slug} (ID: ${businessId})`);
    } else {
      if (Object.keys(bizPayload).length > 0) {
        const { error: updateErr } = await supabase
          .from('businesses')
          .update(bizPayload)
          .eq('slug', slug);

        if (updateErr) {
          console.error('Update error:', updateErr);
          if (updateErr.code === '23505') {
            if (updateErr.message && updateErr.message.includes('custom_domain')) {
              return {
                statusCode: 409,
                body: JSON.stringify({ error: 'This custom domain is already taken by another business. Please choose a different domain.' }),
              };
            }
          }
          throw updateErr;
        }
        console.log(`✅ Business updated: ${slug} (fields: ${Object.keys(bizPayload).join(', ')})`);
      } else {
        console.log(`ℹ️ No changes to save for ${slug}`);
      }

      const { data: updatedRow, error: fetchAfterUpdate } = await supabase
        .from('businesses')
        .select('id')
        .eq('slug', slug)
        .single();

      if (fetchAfterUpdate) {
        console.error('Fetch after update error:', fetchAfterUpdate);
        throw fetchAfterUpdate;
      }
      businessId = updatedRow.id;
    }

    // ─── Referral tracking (only for new businesses, business-to-business) ───
    if (isNew && d.referredBy && d.referredBy !== slug && !d.referredBy.startsWith('aff_')) {
      try {
        const { data: referrer, error: refErr } = await supabase
          .from('businesses')
          .select('id, referral_count, subscription_ends_at')
          .eq('slug', d.referredBy)
          .single();

        if (!refErr && referrer) {
          const newCount = (referrer.referral_count || 0) + 1;
          const updateData = { referral_count: newCount };
          if (newCount % 3 === 0) {
            updateData.subscription_ends_at = new Date(
              new Date(referrer.subscription_ends_at || Date.now()).getTime() + 30 * 24 * 60 * 60 * 1000
            ).toISOString();
          }
          await supabase.from('businesses').update(updateData).eq('id', referrer.id);
          console.log(`Referral count updated for ${d.referredBy} to ${newCount}`);
        }
      } catch (refErr) {
        console.error('Referral error:', refErr.message);
      }
    }

    // ─── Sync related tables ───
    for (const [kind, rows] of Object.entries(normalizedItems)) {
      await syncItems(kind, businessId, rows);
    }

    console.log('=== DONE: ' + slug + ' ===');

    return {
      statusCode: 200,
      body: JSON.stringify({ ok: true, slug }),
    };

  } catch (err) {
    if (err && err.isValidationError) {
      return {
        statusCode: 400,
        body: JSON.stringify({ error: err.message }),
      };
    }
    console.error('=== UNCAUGHT ERROR ===');
    console.error(err.message);
    return {
      statusCode: 500,
      body: JSON.stringify({ error: err.message }),
    };
  }
};

// Exposed for local unit checks; Netlify only invokes `handler`.
exports._internals = { normalizeItems, deepEqual, getProductLimit, hasActiveSubscription };