// netlify/functions/_utils/catalog-pricing.cjs
//
// Server-authoritative pricing for storefront carts. Both initialize-payment
// (Paystack) and submit-offline-booking (bank transfer) call computeTotal so
// the amount a customer is charged always comes from the catalogue, never from
// the browser.
//
// Must stay in sync with the client totals in:
//   src/components/BookingForm.jsx
//   src/components/bio/FoodList.jsx

const MAX_QUANTITY = 99;
const MAX_CART_LINES = 50;
const RENTAL_MAX_DAYS = 365;
const CAR_VIEWING_FEE = 5000;
const DAY_MS = 24 * 60 * 60 * 1000;

class PricingError extends Error {
  constructor(message) {
    super(message);
    this.name = 'PricingError';
    this.isPricingError = true;
  }
}

function toFiniteNumber(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'string' && value.trim() !== '') {
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function requireNonNegativePrice(value, label) {
  const n = toFiniteNumber(value);
  if (n === null || n < 0 || n > 1e12) {
    throw new PricingError(`Invalid price for ${label}`);
  }
  return n;
}

// Mirrors the client rule: use the discount only when it is enabled AND the
// discount price is a positive number. A null/zero discount price must never
// make an item free.
function resolveUnitPrice(row, label) {
  const base = requireNonNegativePrice(row.price, label);
  if (row.discount_enabled) {
    const disc = toFiniteNumber(row.discount_price);
    if (disc !== null && disc > 0) return disc;
  }
  return base;
}

function normalizeQuantity(value) {
  if (value === undefined || value === null || value === '') return 1;
  const n = toFiniteNumber(value);
  if (n === null || !Number.isInteger(n) || n < 1 || n > MAX_QUANTITY) {
    throw new PricingError('Invalid item quantity');
  }
  return n;
}

function normalizeArray(value, label) {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) throw new PricingError(`Invalid ${label} list`);
  if (value.length > MAX_CART_LINES) throw new PricingError(`Too many ${label} in cart`);
  return value;
}

function parseDateOnly(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const d = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return null;
  if (d.toISOString().slice(0, 10) !== value) return null;
  return d;
}

async function computeTotal(supabase, slug, items) {
  if (typeof slug !== 'string' || !slug.trim()) {
    throw new PricingError('Missing business slug');
  }
  if (!items || typeof items !== 'object' || Array.isArray(items)) {
    throw new PricingError('Invalid cart items');
  }

  const { data: biz, error: bizErr } = await supabase
    .from('businesses')
    .select('id')
    .eq('slug', slug)
    .single();

  if (bizErr || !biz) throw new PricingError('Business not found');

  const businessId = biz.id;
  let total = 0;
  let lineCount = 0;

  // 1. Service
  if (items.service) {
    if (typeof items.service !== 'object' || Array.isArray(items.service)) {
      throw new PricingError('Invalid service selection');
    }
    const serviceId = items.service.id;
    if (typeof serviceId !== 'string' || !serviceId.trim()) {
      throw new PricingError('Invalid service selection');
    }
    const { data: service, error } = await supabase
      .from('business_services')
      .select('price, discount_enabled, discount_price')
      .eq('service_id', serviceId)
      .eq('business_id', businessId)
      .single();

    if (error || !service) throw new PricingError(`Service ${serviceId} not found`);
    const qty = normalizeQuantity(items.service.quantity);
    total += resolveUnitPrice(service, 'service') * qty;
    lineCount += 1;
  }

  // 2. Products
  const products = normalizeArray(items.products, 'products');
  for (const p of products) {
    if (!p || typeof p !== 'object' || Array.isArray(p) || typeof p.id !== 'string' || !p.id.trim()) {
      throw new PricingError('Invalid product selection');
    }
    const qty = normalizeQuantity(p.quantity);
    const { data: product, error } = await supabase
      .from('business_products')
      .select('price, discount_enabled, discount_price')
      .eq('product_id', p.id)
      .eq('business_id', businessId)
      .single();

    if (error || !product) throw new PricingError(`Product ${p.id} not found`);
    total += resolveUnitPrice(product, 'product') * qty;
    lineCount += 1;
  }

  // 3. Food items (including addons)
  const food = normalizeArray(items.food, 'food');
  for (const f of food) {
    if (!f || typeof f !== 'object' || Array.isArray(f) || typeof f.id !== 'string' || !f.id.trim()) {
      throw new PricingError('Invalid food selection');
    }
    const qty = normalizeQuantity(f.quantity);
    const { data: foodRow, error } = await supabase
      .from('business_food')
      .select('price, addons')
      .eq('food_id', f.id)
      .eq('business_id', businessId)
      .single();

    if (error || !foodRow) throw new PricingError(`Food item ${f.id} not found`);

    let itemTotal = requireNonNegativePrice(foodRow.price, 'food item') * qty;
    const dbAddons = Array.isArray(foodRow.addons) ? foodRow.addons : [];
    const clientAddons =
      f.addons && typeof f.addons === 'object' && !Array.isArray(f.addons) ? f.addons : {};

    const seenOptions = new Set();
    for (const groupId of Object.keys(clientAddons)) {
      const group = dbAddons.find((g) => g && g.id === groupId);
      if (!group || !Array.isArray(group.options)) continue;

      const selected = clientAddons[groupId];
      const selectedOptions = Array.isArray(selected) ? selected : selected ? [selected] : [];
      for (const opt of selectedOptions) {
        if (!opt || typeof opt !== 'object' || typeof opt.name !== 'string') continue;
        const key = `${groupId}\u0000${opt.name}`;
        if (seenOptions.has(key)) continue;
        const dbOpt = group.options.find((o) => o && o.name === opt.name);
        if (!dbOpt) continue;
        const optPrice = toFiniteNumber(dbOpt.price);
        if (optPrice === null || optPrice < 0) continue;
        seenOptions.add(key);
        itemTotal += optPrice * qty;
      }
    }

    total += itemTotal;
    lineCount += 1;
  }

  // 4. Car
  if (items.car) {
    if (typeof items.car !== 'object' || Array.isArray(items.car) || typeof items.car.id !== 'string' || !items.car.id.trim()) {
      throw new PricingError('Invalid vehicle selection');
    }
    const { data: car, error } = await supabase
      .from('business_cars')
      .select('price, type')
      .eq('car_id', items.car.id)
      .eq('business_id', businessId)
      .single();

    if (error || !car) throw new PricingError(`Car ${items.car.id} not found`);
    const carPrice = requireNonNegativePrice(car.price, 'vehicle');

    // Always trust the catalogue's car type, never the client's.
    if (car.type === 'rent') {
      const start = parseDateOnly(items.car.startDate);
      const end = parseDateOnly(items.car.endDate);
      if (!start || !end) throw new PricingError('Rental start and end dates are required');
      const diffMs = end.getTime() - start.getTime();
      if (diffMs <= 0) throw new PricingError('Rental return date must be after the pick-up date');
      let diffDays = Math.ceil(diffMs / DAY_MS);
      if (diffDays < 1) diffDays = 1;
      if (diffDays > RENTAL_MAX_DAYS) throw new PricingError('Rental period is too long');
      total += carPrice * diffDays;
    } else {
      // Sale listings are booked as a viewing appointment with a flat fee.
      total += CAR_VIEWING_FEE;
    }
    lineCount += 1;
  }

  if (lineCount === 0) throw new PricingError('No items selected');

  total = Math.round(total * 100) / 100;
  if (!Number.isFinite(total) || total <= 0) throw new PricingError('Invalid order total');
  return total;
}

// Canonical order type derived from the cart itself (and the catalogue for
// vehicles). Never trust the client's `type` — it decides whether a booking is
// treated as an appointment, a product order or a car rental.
async function resolveOrderType(supabase, slug, items) {
  if (typeof slug !== 'string' || !slug.trim()) {
    throw new PricingError('Missing business slug');
  }
  if (!items || typeof items !== 'object' || Array.isArray(items)) {
    throw new PricingError('Invalid cart items');
  }

  if (items.car && typeof items.car === 'object' && !Array.isArray(items.car)) {
    const { data: biz, error: bizErr } = await supabase
      .from('businesses')
      .select('id')
      .eq('slug', slug)
      .single();
    if (bizErr || !biz) throw new PricingError('Business not found');

    const { data: car, error } = await supabase
      .from('business_cars')
      .select('type')
      .eq('car_id', items.car.id)
      .eq('business_id', biz.id)
      .single();
    if (error || !car) throw new PricingError('Vehicle not found');
    return car.type === 'rent' ? 'car_rental' : 'car_viewing';
  }

  if (Array.isArray(items.food) && items.food.length > 0) return 'food';
  if (Array.isArray(items.products) && items.products.length > 0) return 'product';
  if (items.service) return 'service';
  return null;
}

// Offline bookings store client-shaped items (products use `qty`, car carries
// the full vehicle object, etc.). Convert them to the pricing shape.
function toPricingItems(items) {
  if (!items || typeof items !== 'object' || Array.isArray(items)) return {};
  const out = {};

  if (items.service && typeof items.service === 'object' && !Array.isArray(items.service)) {
    out.service = { id: items.service.id, quantity: 1 };
  }
  if (Array.isArray(items.products)) {
    out.products = items.products.map((p) => ({
      id: p && p.id,
      quantity: p && (p.quantity ?? p.qty ?? 1),
    }));
  }
  if (Array.isArray(items.food)) {
    out.food = items.food.map((f) => ({
      id: f && f.id,
      quantity: f && (f.quantity ?? 1),
      addons: f && f.addons,
    }));
  }
  if (items.car && typeof items.car === 'object' && !Array.isArray(items.car)) {
    out.car = {
      id: items.car.id,
      startDate: items.car.startDate ?? null,
      endDate: items.car.endDate ?? null,
    };
  }
  return out;
}

module.exports = {
  computeTotal,
  resolveOrderType,
  toPricingItems,
  PricingError,
  MAX_QUANTITY,
  CAR_VIEWING_FEE,
};
