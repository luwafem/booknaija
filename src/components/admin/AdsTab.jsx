// src/components/admin/AdsTab.jsx
// Admin UI for the Five9 ad system (Phase 0, admin-sold).
// Sections: Campaigns · Packages · Ad-free · Restrictions
// Backed by /.netlify/functions/admin-ads (admin_token cookie + CSRF on POST).
import { useCallback, useEffect, useMemo, useState } from 'react';
import { getCsrfToken } from '../../lib/csrf';
import { optimizeCloudinaryUrl, CLOUD_NAME, UPLOAD_PRESET } from '../../lib/dashboardHelpers';
import { NIGERIA_LOCATIONS, getCitiesForState, canonicalState } from '../../data/nigeriaLocations';
import Modal from '../ui/Modal';
import ConfirmDialog from '../ui/ConfirmDialog';

// ─────────────────────────────────────────────────────────────────────────────
// Constants & helpers
// ─────────────────────────────────────────────────────────────────────────────
const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const STATUS_META = {
  draft: { label: 'Draft', cls: 'bg-zinc-700/60 text-zinc-300 border-zinc-600' },
  pending_review: { label: 'Pending review', cls: 'bg-yellow-500/15 text-yellow-300 border-yellow-500/30' },
  approved: { label: 'Approved', cls: 'bg-blue-500/15 text-blue-300 border-blue-500/30' },
  active: { label: 'Active', cls: 'bg-green-500/15 text-green-300 border-green-500/30' },
  paused: { label: 'Paused', cls: 'bg-purple-500/15 text-purple-300 border-purple-500/30' },
  rejected: { label: 'Rejected', cls: 'bg-red-500/15 text-red-300 border-red-500/30' },
  ended: { label: 'Ended', cls: 'bg-zinc-800 text-zinc-500 border-zinc-700' },
};

const KIND_LABELS = { paid: 'Paid', house: 'House', legacy: 'Legacy' };

const DEST_LABELS = {
  website: 'Website (https://)',
  whatsapp: 'WhatsApp',
  phone: 'Phone (tel:)',
  email: 'Email (mailto:)',
  internal: 'Five9 internal link (house only)',
};
const DEST_PLACEHOLDERS = {
  website: 'https://example.com/landing',
  whatsapp: '0801 234 5678 or https://wa.me/2348012345678',
  phone: '0801 234 5678',
  email: 'hello@example.com',
  internal: '/signup',
};

const BUSINESS_TYPE_OPTIONS = [
  'Lash Artist', 'Hair Stylist', 'Makeup Artist', 'Nail Technician',
  'Skin Care / Facialist', 'Fashion / Boutique', 'Restaurant / Food',
  'Auto Dealer / Rental', 'Real Estate', 'Shortlet', 'Cleaner', 'Tutor', 'Other',
];

const inputCls =
  'w-full bg-zinc-950/60 border border-zinc-700 text-white text-sm rounded-lg px-3 py-2 placeholder-zinc-600 focus:outline-none focus:border-zinc-500 focus:ring-1 focus:ring-zinc-500/40';
const labelCls = 'block text-[10px] font-bold text-zinc-400 uppercase tracking-[0.15em] mb-1.5';
const btnPrimary =
  'inline-flex items-center justify-center gap-1.5 rounded-lg bg-white text-zinc-900 px-4 py-2 text-xs font-bold hover:bg-zinc-200 transition-colors disabled:opacity-50 disabled:cursor-not-allowed';
const btnGhost =
  'inline-flex items-center justify-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800/60 text-zinc-200 px-3 py-1.5 text-xs font-semibold hover:bg-zinc-700/70 transition-colors disabled:opacity-50 disabled:cursor-not-allowed';
const btnDanger =
  'inline-flex items-center justify-center gap-1.5 rounded-lg border border-red-500/30 bg-red-500/10 text-red-300 px-3 py-1.5 text-xs font-semibold hover:bg-red-500/20 transition-colors disabled:opacity-50 disabled:cursor-not-allowed';

function fmtNaira(kobo) {
  return `₦${(Number(kobo || 0) / 100).toLocaleString('en-NG', { maximumFractionDigits: 2 })}`;
}
function nairaToKobo(value) {
  const n = Number(String(value || '').replace(/,/g, ''));
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.round(n * 100);
}
function koboToNaira(kobo) {
  return kobo === null || kobo === undefined || kobo === '' ? '' : String(Number(kobo) / 100);
}
function fmtWat(iso, withTime = true) {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleString('en-NG', {
    timeZone: 'Africa/Lagos',
    day: 'numeric', month: 'short', year: 'numeric',
    ...(withTime ? { hour: '2-digit', minute: '2-digit', hour12: false } : {}),
  });
}
// datetime-local input treated as WAT (UTC+1, no DST).
function isoToWatInput(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const w = new Date(d.getTime() + 60 * 60 * 1000);
  return w.toISOString().slice(0, 16);
}
function watInputToIso(value) {
  if (!value) return null;
  const d = new Date(`${value}:00+01:00`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}
function minutesToHHMM(m) {
  if (m === null || m === undefined || !Number.isFinite(Number(m))) return '';
  const n = Math.max(0, Math.min(1439, Number(m)));
  return `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;
}
function hhmmToMinutes(v) {
  if (!v) return null;
  const [h, m] = v.split(':').map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
  return h * 60 + m;
}

const EMPTY_TARGETING = {
  business_types: [],
  states: [],
  cities: {},
  devices: [],
  days: [],
  start_minute: null,
  end_minute: null,
  pages: [],
};

function normalizeTargeting(t) {
  const src = t && typeof t === 'object' ? t : {};
  return {
    business_types: Array.isArray(src.business_types) ? src.business_types : [],
    states: Array.isArray(src.states) ? src.states : [],
    cities: src.cities && typeof src.cities === 'object' && !Array.isArray(src.cities) ? src.cities : {},
    devices: Array.isArray(src.devices) ? src.devices : [],
    days: Array.isArray(src.days) ? src.days : [],
    start_minute: src.start_minute ?? null,
    end_minute: src.end_minute ?? null,
    pages: Array.isArray(src.pages) ? src.pages : [],
  };
}

function emptyCampaignForm(kind = 'paid') {
  return {
    id: null,
    name: '',
    kind,
    advertiser_id: '',
    advertiser_email: '',
    advertiser_name: '',
    advertiser_company: '',
    package_id: '',
    duration_days: '',
    price_naira: '',
    payment_status: kind === 'house' ? 'comp' : 'unpaid',
    payment_method: kind === 'house' ? 'comp' : 'offline',
    priority: 0,
    starts_at: '',
    ends_at: '',
    targeting: { ...EMPTY_TARGETING },
    max_impressions: '',
    creative: {
      title: '',
      body: '',
      cta_text: 'Learn More',
      image_url: '',
      media_type: 'image',
      destination_type: kind === 'house' ? 'internal' : 'website',
      destination: kind === 'house' ? '/signup' : '',
    },
  };
}

function campaignToForm(c) {
  const cr = c.creative || {};
  return {
    id: c.id,
    name: c.name || '',
    kind: c.kind || 'paid',
    advertiser_id: c.advertiser_id || '',
    advertiser_email: c.advertiser?.email || '',
    advertiser_name: c.advertiser?.full_name || '',
    advertiser_company: c.advertiser?.company || '',
    package_id: c.package_id || '',
    duration_days: c.duration_days ?? '',
    price_naira: koboToNaira(c.price_kobo),
    payment_status: c.payment_status || 'unpaid',
    payment_method: c.payment_method || 'offline',
    priority: c.priority ?? 0,
    starts_at: isoToWatInput(c.starts_at),
    ends_at: isoToWatInput(c.ends_at),
    targeting: normalizeTargeting(c.targeting),
    max_impressions: c.max_impressions ?? '',
    creative: {
      title: cr.title || '',
      body: cr.body || '',
      cta_text: cr.cta_text || 'Learn More',
      image_url: cr.image_url || '',
      media_type: cr.media_type || 'image',
      destination_type: cr.destination_type || (c.kind === 'house' ? 'internal' : 'website'),
      destination: cr.destination || '',
    },
    status: c.status,
    rejection_reason: c.rejection_reason || '',
    review_note: c.review_note || '',
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Small presentational pieces
// ─────────────────────────────────────────────────────────────────────────────
function Badge({ children, className = '' }) {
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border ${className}`}>
      {children}
    </span>
  );
}

function StatusBadge({ status }) {
  const m = STATUS_META[status] || { label: status || '-', cls: 'bg-zinc-800 text-zinc-400 border-zinc-700' };
  return <Badge className={m.cls}>{m.label}</Badge>;
}

function Notice({ tone = 'error', children, onClose }) {
  if (!children) return null;
  const tones = {
    error: 'border-red-500/30 bg-red-500/10 text-red-300',
    success: 'border-green-500/30 bg-green-500/10 text-green-300',
    info: 'border-blue-500/30 bg-blue-500/10 text-blue-200',
  };
  return (
    <div className={`mb-4 rounded-xl border px-4 py-3 text-xs leading-relaxed flex items-start justify-between gap-3 ${tones[tone] || tones.info}`}>
      <div className="whitespace-pre-line">{children}</div>
      {onClose && (
        <button type="button" onClick={onClose} className="opacity-60 hover:opacity-100 shrink-0" aria-label="Dismiss">✕</button>
      )}
    </div>
  );
}

function ChipToggle({ active, onClick, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
        active
          ? 'bg-white text-zinc-900 border-white'
          : 'bg-zinc-950/40 text-zinc-300 border-zinc-700 hover:border-zinc-500'
      }`}
    >
      {children}
    </button>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Targeting editor
// ─────────────────────────────────────────────────────────────────────────────
function TargetingEditor({ value, onChange }) {
  const t = value || EMPTY_TARGETING;
  const patch = (p) => onChange({ ...t, ...p });

  const toggleArray = (key, item) => {
    const list = Array.isArray(t[key]) ? t[key] : [];
    patch({ [key]: list.includes(item) ? list.filter((x) => x !== item) : [...list, item] });
  };

  const cityStates = Object.keys(t.cities || {}).filter((st) => (t.cities[st] || []).length > 0);
  const selectedStates = [...new Set([...t.states, ...cityStates])].map((s) => canonicalState(s) || s);

  const addState = (st) => {
    if (!st || selectedStates.includes(st)) return;
    patch({ states: [...t.states, st] });
  };
  const removeState = (st) => {
    const cities = { ...(t.cities || {}) };
    delete cities[st];
    patch({
      states: t.states.filter((x) => x.toLowerCase() !== st.toLowerCase()),
      cities,
    });
  };
  const addCity = (st, city) => {
    if (!city) return;
    const cityList = t.cities?.[st] || [];
    if (cityList.includes(city)) return;
    const cities = { ...(t.cities || {}), [st]: [...cityList, city] };
    // A state with specific cities is no longer state-only.
    patch({
      cities,
      states: t.states.filter((x) => x.toLowerCase() !== st.toLowerCase()),
    });
  };
  const removeCity = (st, city) => {
    const nextList = (t.cities?.[st] || []).filter((c) => c !== city);
    const cities = { ...(t.cities || {}) };
    if (nextList.length) cities[st] = nextList;
    else delete cities[st];
    patch({ cities, states: nextList.length ? t.states : [...new Set([...t.states, st])] });
  };

  const [stateToAdd, setStateToAdd] = useState('');
  const availableStates = NIGERIA_LOCATIONS.map((l) => l.state).filter((s) => !selectedStates.includes(s));

  return (
    <div className="space-y-5">
      <div className="text-[11px] text-zinc-500 leading-relaxed">
        Leave any section empty for “all”. Targeting is evaluated at serve time in WAT.
      </div>

      {/* Business type */}
      <div>
        <p className={labelCls}>Business type <span className="text-zinc-500 normal-case tracking-normal font-normal">(empty = any)</span></p>
        <div className="flex flex-wrap gap-1.5">
          {BUSINESS_TYPE_OPTIONS.map((bt) => (
            <ChipToggle key={bt} active={t.business_types.includes(bt)} onClick={() => toggleArray('business_types', bt)}>{bt}</ChipToggle>
          ))}
        </div>
      </div>

      {/* Page */}
      <div>
        <p className={labelCls}>Page <span className="text-zinc-500 normal-case tracking-normal font-normal">(empty = all business pages)</span></p>
        <div className="flex flex-wrap gap-1.5">
          {[['profile', 'Business profile'], ['property', 'Property details'], ['booking', 'Booking page']].map(([k, l]) => (
            <ChipToggle key={k} active={t.pages.includes(k)} onClick={() => toggleArray('pages', k)}>{l}</ChipToggle>
          ))}
        </div>
      </div>

      {/* Location */}
      <div>
        <div className="flex items-center justify-between mb-1.5">
          <p className={labelCls + ' mb-0'}>Location <span className="text-zinc-500 normal-case tracking-normal font-normal">(empty = nationwide)</span></p>
          <div className="flex items-center gap-2">
            <select
              className={`${inputCls} !w-44 !py-1.5 !text-xs`}
              value={stateToAdd}
              onChange={(e) => {
                const st = e.target.value;
                setStateToAdd('');
                if (st) addState(st);
              }}
            >
              <option value="">+ Add state…</option>
              {availableStates.map((s) => (
                <option key={s} value={s}>{s === 'FCT' ? 'FCT (Abuja)' : s}</option>
              ))}
            </select>
          </div>
        </div>
        {selectedStates.length === 0 ? (
          <p className="text-xs text-zinc-500 bg-zinc-950/40 border border-dashed border-zinc-800 rounded-lg px-3 py-2">
            Nationwide: the ad can show in every state.
          </p>
        ) : (
          <div className="space-y-2">
            {selectedStates.map((st) => {
              const cities = t.cities?.[st] || [];
              const cityOptions = getCitiesForState(st);
              return (
                <div key={st} className="rounded-xl border border-zinc-700 bg-zinc-950/40 p-3">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-bold text-white">{st === 'FCT' ? 'FCT (Abuja)' : st}</span>
                      <Badge className={cities.length ? 'bg-purple-500/15 text-purple-300 border-purple-500/30' : 'bg-zinc-800 text-zinc-300 border-zinc-700'}>
                        {cities.length ? `state + city (${cities.length})` : 'state only'}
                      </Badge>
                    </div>
                    <button type="button" className="text-[11px] text-zinc-400 hover:text-red-300" onClick={() => removeState(st)}>Remove</button>
                  </div>
                  <div className="flex flex-wrap gap-1.5 mb-2">
                    {cities.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => removeCity(st, c)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] bg-purple-500/20 text-purple-200 border border-purple-500/30 hover:bg-purple-500/30"
                        title="Remove city"
                      >
                        {c} <span aria-hidden="true">×</span>
                      </button>
                    ))}
                  </div>
                  <select
                    className={`${inputCls} !py-1.5 !text-xs`}
                    value=""
                    onChange={(e) => addCity(st, e.target.value)}
                  >
                    <option value="">+ Narrow to city (optional)…</option>
                    {cityOptions.filter((c) => !cities.includes(c)).map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                  <p className="text-[10px] text-zinc-500 mt-1.5">
                    No city selected = whole state. Adding a city restricts this state to that city only.
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Device */}
      <div>
        <p className={labelCls}>Device <span className="text-zinc-500 normal-case tracking-normal font-normal">(empty = all)</span></p>
        <div className="flex flex-wrap gap-1.5">
          {['mobile', 'tablet', 'desktop'].map((d) => (
            <ChipToggle key={d} active={t.devices.includes(d)} onClick={() => toggleArray('devices', d)}>{d}</ChipToggle>
          ))}
        </div>
      </div>

      {/* Dayparting */}
      <div>
        <p className={labelCls}>Days &amp; time (WAT) <span className="text-zinc-500 normal-case tracking-normal font-normal">(empty = all day, every day)</span></p>
        <div className="flex flex-wrap gap-1.5 mb-2">
          {DAY_LABELS.map((label, idx) => (
            <ChipToggle key={label} active={t.days.includes(idx)} onClick={() => toggleArray('days', idx)}>{label}</ChipToggle>
          ))}
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 items-end">
          <div>
            <label className="block text-[10px] text-zinc-500 mb-1">From (WAT)</label>
            <input
              type="time"
              className={inputCls}
              value={minutesToHHMM(t.start_minute)}
              onChange={(e) => patch({ start_minute: hhmmToMinutes(e.target.value) })}
            />
          </div>
          <div>
            <label className="block text-[10px] text-zinc-500 mb-1">To (WAT)</label>
            <input
              type="time"
              className={inputCls}
              value={minutesToHHMM(t.end_minute)}
              onChange={(e) => patch({ end_minute: hhmmToMinutes(e.target.value) })}
            />
          </div>
          <button
            type="button"
            className={`${btnGhost} h-[38px]`}
            onClick={() => patch({ days: [], start_minute: null, end_minute: null })}
          >
            Clear dayparting
          </button>
        </div>
        <p className="text-[10px] text-zinc-500 mt-1.5">
          If “To” is earlier than “From”, the window crosses midnight (e.g. 22:00 → 02:00).
        </p>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Creative image upload (Cloudinary unsigned widget)
// ─────────────────────────────────────────────────────────────────────────────
let cloudinaryScriptPromise = null;
function loadCloudinaryWidget() {
  if (typeof window === 'undefined') return Promise.reject(new Error('no window'));
  if (window.cloudinary) return Promise.resolve(window.cloudinary);
  if (!cloudinaryScriptPromise) {
    cloudinaryScriptPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://widget.cloudinary.com/v2.0/global/all.js';
      script.async = true;
      script.onload = () => resolve(window.cloudinary);
      script.onerror = () => reject(new Error('Could not load the image uploader.'));
      document.head.appendChild(script);
    });
  }
  return cloudinaryScriptPromise;
}

// ─────────────────────────────────────────────────────────────────────────────
// Campaign form modal
// ─────────────────────────────────────────────────────────────────────────────
function CampaignFormModal({ initial, packages, advertisers, onClose, onSaved }) {
  const [form, setForm] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [uploading, setUploading] = useState(false);

  const isNew = !form.id;
  const isLegacy = form.kind === 'legacy';
  const cr = form.creative;

  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }));
  const setCr = (key, value) => setForm((f) => ({ ...f, creative: { ...f.creative, [key]: value } }));
  const setTargeting = (t) => setForm((f) => ({ ...f, targeting: t }));

  const onPickPackage = (pkgId) => {
    const pkg = packages.find((p) => p.id === pkgId);
    setForm((f) => ({
      ...f,
      package_id: pkgId,
      ...(pkg ? { duration_days: pkg.duration_days, price_naira: koboToNaira(pkg.price_kobo) } : {}),
    }));
  };

  const handleUpload = async () => {
    setError('');
    setUploading(true);
    try {
      const cloudinary = await loadCloudinaryWidget();
      const widget = cloudinary.createUploadWidget(
        {
          cloudName: CLOUD_NAME,
          uploadPreset: UPLOAD_PRESET,
          sources: ['local', 'url'],
          multiple: false,
          maxFiles: 1,
          clientAllowedFormats: ['image'],
          maxImageWidth: 1200,
        },
        (err, result) => {
          if (err) { setError('Image upload failed. Please try another image.'); setUploading(false); return; }
          if (result && result.event === 'success' && result.info?.secure_url) {
            setCr('image_url', optimizeCloudinaryUrl(result.info.secure_url));
          }
          if (result && (result.event === 'close' || result.event === 'success')) setUploading(false);
        }
      );
      widget.open();
    } catch (e) {
      setError(e.message || 'Could not open the image uploader.');
      setUploading(false);
    }
  };

  const buildPayload = (mode) => {
    const targeting = { ...form.targeting };
    // Keep cities only for states that actually have entries.
    const cities = {};
    for (const [st, list] of Object.entries(targeting.cities || {})) {
      if (Array.isArray(list) && list.length) cities[st] = list;
    }
    targeting.cities = cities;
    // States that are city-targeted shouldn't also be state-only.
    const cityKeys = new Set(Object.keys(cities).map((s) => s.toLowerCase()));
    targeting.states = (targeting.states || []).filter((s) => !cityKeys.has(s.toLowerCase()));

    const payload = {
      action: 'save_campaign',
      id: form.id || undefined,
      name: form.name,
      kind: form.kind === 'house' && !form.id ? 'house' : form.kind,
      advertiser_id: form.advertiser_id || (form.advertiser_email ? undefined : null),
      advertiser_email: form.advertiser_email || undefined,
      advertiser_name: form.advertiser_name || undefined,
      advertiser_company: form.advertiser_company || undefined,
      package_id: form.package_id || (form.id ? null : undefined),
      duration_days: form.duration_days === '' ? undefined : Number(form.duration_days),
      price_kobo: form.price_naira === '' ? undefined : nairaToKobo(form.price_naira),
      payment_status: form.payment_status,
      payment_method: form.payment_method,
      priority: Number(form.priority) || 0,
      starts_at: watInputToIso(form.starts_at),
      ends_at: watInputToIso(form.ends_at),
      targeting,
      max_impressions: form.max_impressions === '' ? null : Number(form.max_impressions),
      creative: {
        title: cr.title,
        body: cr.body,
        cta_text: cr.cta_text,
        image_url: cr.image_url,
        media_type: cr.image_url ? 'image' : 'none',
        destination_type: cr.destination_type,
        destination: cr.destination,
      },
      review_note: form.review_note || undefined,
    };

    if (mode === 'publish') payload.publish = true;
    if (mode === 'review') payload.submit_review = true;
    return payload;
  };

  const submit = async (mode) => {
    setError('');
    setInfo('');
    // Quick client-side checks (server re-validates).
    if (!form.name.trim()) { setError('Campaign name is required.'); return; }
    if (!cr.title.trim()) { setError('Creative title is required.'); return; }
    if (cr.title.trim().length > 60) { setError('Creative title must be 60 characters or fewer.'); return; }
    if ((cr.body || '').trim().length > 120) { setError('Creative body must be 120 characters or fewer.'); return; }
    if ((cr.cta_text || '').trim().length > 20) { setError('CTA text must be 20 characters or fewer.'); return; }
    if (!cr.destination.trim()) { setError('Destination is required.'); return; }

    setSaving(true);
    try {
      const res = await fetch('/.netlify/functions/admin-ads', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': getCsrfToken() },
        body: JSON.stringify(buildPayload(mode)),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.ok === false) {
        setError(data.error || `Save failed (${res.status})`);
        setSaving(false);
        return;
      }
      await onSaved(data.campaign);
      onClose();
    } catch (e) {
      setError(e.message || 'Network error. Please try again.');
      setSaving(false);
    }
  };

  const canPublish = !isLegacy;
  const titleText = isNew ? 'New campaign' : `Edit campaign · ${isLegacy ? 'Legacy (read-only creative rules)' : form.name}`;

  return (
    <Modal
      title={titleText}
      eyebrow={isNew ? 'Ad campaigns' : 'Ad campaign'}
      onClose={onClose}
      theme="dark"
      size="5xl"
      bodyClassName="px-5 sm:px-6 py-5"
    >
      <Notice tone="error" onClose={() => setError('')}>{error}</Notice>
      {info && <Notice tone="info">{info}</Notice>}

      <div className="space-y-6">
        {/* ── Basics ── */}
        <section>
          <h4 className="text-xs font-bold text-white uppercase tracking-[0.15em] mb-3">Campaign</h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className={labelCls}>Campaign name *</label>
              <input className={inputCls} value={form.name} onChange={(e) => set('name', e.target.value)} placeholder="e.g. Glow Salon, Lagos launch" maxLength={120} />
            </div>

            <div>
              <label className={labelCls}>Kind</label>
              <select className={inputCls} value={form.kind} onChange={(e) => {
                const kind = e.target.value;
                setForm((f) => ({
                  ...f,
                  kind,
                  payment_status: kind === 'house' ? 'comp' : f.payment_status,
                  payment_method: kind === 'house' ? 'comp' : f.payment_method,
                  creative: {
                    ...f.creative,
                    destination_type: kind === 'house' && !['internal'].includes(f.creative.destination_type) ? 'internal' : f.creative.destination_type,
                  },
                }));
              }} disabled={!isNew}>
                <option value="paid">Paid advertiser</option>
                <option value="house">House (Five9 promo)</option>
                {isLegacy && <option value="legacy">Legacy (imported)</option>}
              </select>
              <p className="text-[10px] text-zinc-500 mt-1">
                {isLegacy ? 'Imported from the old local_ads table.' : form.kind === 'house' ? 'House promos fill spare slots and are the fallback when no paid ad matches.' : 'Paid campaigns rank before house promos.'}
              </p>
            </div>

            <div>
              <label className={labelCls}>Priority <span className="text-zinc-500 normal-case tracking-normal font-normal">(higher = first)</span></label>
              <input type="number" className={inputCls} value={form.priority} onChange={(e) => set('priority', e.target.value)} />
            </div>
          </div>
        </section>

        {/* ── Advertiser (paid / legacy) ── */}
        {form.kind !== 'house' && (
          <section>
            <h4 className="text-xs font-bold text-white uppercase tracking-[0.15em] mb-3">Advertiser <span className="text-zinc-500 font-normal normal-case tracking-normal">(optional for offline deals)</span></h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className={labelCls}>Existing advertiser account</label>
                <select
                  className={inputCls}
                  value={form.advertiser_id || ''}
                  onChange={(e) => {
                    const id = e.target.value;
                    const adv = advertisers.find((a) => a.id === id);
                    setForm((f) => ({
                      ...f,
                      advertiser_id: id,
                      advertiser_email: adv ? adv.email : f.advertiser_email,
                      advertiser_name: adv ? (adv.full_name || '') : f.advertiser_name,
                      advertiser_company: adv ? (adv.company || '') : f.advertiser_company,
                    }));
                  }}
                >
                  <option value="">None (create by email below)</option>
                  {advertisers.map((a) => (
                    <option key={a.id} value={a.id}>{a.email}{a.full_name ? ` · ${a.full_name}` : ''}{a.company ? ` (${a.company})` : ''}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelCls}>Advertiser email</label>
                <input type="email" className={inputCls} value={form.advertiser_email} onChange={(e) => setForm((f) => ({ ...f, advertiser_email: e.target.value, advertiser_id: '' }))} placeholder="advertiser@example.com" />
                <p className="text-[10px] text-zinc-500 mt-1">If no account exists, an advertiser login is created by email so they can see clicks/CTR in the portal later.</p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>Contact name</label>
                  <input className={inputCls} value={form.advertiser_name} onChange={(e) => set('advertiser_name', e.target.value)} />
                </div>
                <div>
                  <label className={labelCls}>Company</label>
                  <input className={inputCls} value={form.advertiser_company} onChange={(e) => set('advertiser_company', e.target.value)} />
                </div>
              </div>
            </div>
          </section>
        )}

        {/* ── Package & payment ── */}
        <section>
          <h4 className="text-xs font-bold text-white uppercase tracking-[0.15em] mb-3">Package &amp; payment</h4>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className={labelCls}>Package</label>
              <select className={inputCls} value={form.package_id || ''} onChange={(e) => onPickPackage(e.target.value)}>
                <option value="">Custom / none</option>
                {packages.filter((p) => p.active !== false || p.id === form.package_id).map((p) => (
                  <option key={p.id} value={p.id}>{p.name} · {p.duration_days}d · {fmtNaira(p.price_kobo)}</option>
                ))}
              </select>
              <p className="text-[10px] text-zinc-500 mt-1">Price and duration are snapshotted onto the campaign when saved.</p>
            </div>
            <div>
              <label className={labelCls}>Duration (days)</label>
              <input type="number" min="1" max="365" className={inputCls} value={form.duration_days} onChange={(e) => set('duration_days', e.target.value)} placeholder="7 / 14 / 30" />
            </div>
            <div>
              <label className={labelCls}>Price (₦)</label>
              <input type="number" min="0" step="50" className={inputCls} value={form.price_naira} onChange={(e) => set('price_naira', e.target.value)} placeholder="0" />
            </div>
            <div>
              <label className={labelCls}>Payment status</label>
              <select className={inputCls} value={form.payment_status} onChange={(e) => set('payment_status', e.target.value)}>
                <option value="unpaid">Unpaid</option>
                <option value="paid">Paid (Paystack)</option>
                <option value="offline">Paid offline</option>
                <option value="comp">Comp (free)</option>
              </select>
            </div>
            <div>
              <label className={labelCls}>Payment method</label>
              <select className={inputCls} value={form.payment_method || ''} onChange={(e) => set('payment_method', e.target.value)}>
                <option value="">-</option>
                <option value="offline">Offline (bank transfer / cash)</option>
                <option value="paystack">Paystack payment link</option>
                <option value="comp">Comp</option>
                {form.kind !== 'paid' && <option value="legacy">Legacy import</option>}
              </select>
            </div>
            <div>
              <label className={labelCls}>Flight start (WAT)</label>
              <input type="datetime-local" className={inputCls} value={form.starts_at} onChange={(e) => set('starts_at', e.target.value)} />
            </div>
            <div>
              <label className={labelCls}>Flight end (WAT)</label>
              <input type="datetime-local" className={inputCls} value={form.ends_at} onChange={(e) => set('ends_at', e.target.value)} />
              <p className="text-[10px] text-zinc-500 mt-1">Leave end blank to auto-calculate from duration on activation/publish.</p>
            </div>
            <div>
              <label className={labelCls}>Max impressions <span className="text-zinc-500 normal-case tracking-normal font-normal">(optional, dormant)</span></label>
              <input type="number" min="1" className={inputCls} value={form.max_impressions} onChange={(e) => set('max_impressions', e.target.value)} placeholder="Unlimited" />
            </div>
          </div>
        </section>

        {/* ── Creative ── */}
        <section>
          <h4 className="text-xs font-bold text-white uppercase tracking-[0.15em] mb-3">Creative</h4>
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
            <div className="lg:col-span-3 space-y-4">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className={labelCls + ' mb-0'}>Title *</label>
                  <span className={`text-[10px] tabular-nums ${cr.title.length > 60 ? 'text-red-400' : 'text-zinc-500'}`}>{cr.title.length} / 60</span>
                </div>
                <input className={inputCls} value={cr.title} onChange={(e) => setCr('title', e.target.value)} maxLength={70} placeholder="Short, clear headline" />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className={labelCls + ' mb-0'}>Body</label>
                  <span className={`text-[10px] tabular-nums ${cr.body.length > 120 ? 'text-red-400' : 'text-zinc-500'}`}>{cr.body.length} / 120</span>
                </div>
                <textarea rows={2} className={inputCls + ' resize-none'} value={cr.body} onChange={(e) => setCr('body', e.target.value)} maxLength={140} placeholder="One or two short lines about the offer" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className={labelCls + ' mb-0'}>CTA text</label>
                    <span className={`text-[10px] tabular-nums ${cr.cta_text.length > 20 ? 'text-red-400' : 'text-zinc-500'}`}>{cr.cta_text.length} / 20</span>
                  </div>
                  <input className={inputCls} value={cr.cta_text} onChange={(e) => setCr('cta_text', e.target.value)} maxLength={30} placeholder="Learn More" />
                </div>
                <div>
                  <label className={labelCls}>Destination type</label>
                  <select className={inputCls} value={cr.destination_type} onChange={(e) => setCr('destination_type', e.target.value)}>
                    {Object.entries(DEST_LABELS).map(([k, l]) => (
                      <option key={k} value={k} disabled={k === 'internal' && form.kind !== 'house'}>{l}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className={labelCls}>Destination *</label>
                <input
                  className={inputCls}
                  value={cr.destination}
                  onChange={(e) => setCr('destination', e.target.value)}
                  placeholder={DEST_PLACEHOLDERS[cr.destination_type] || ''}
                />
                <p className="text-[10px] text-zinc-500 mt-1">
                  {cr.destination_type === 'website'
                    ? 'https:// only. Google Analytics UTM parameters are added automatically on click.'
                    : cr.destination_type === 'internal'
                    ? 'Site-relative path (e.g. /signup). Only available to house campaigns.'
                    : cr.destination_type === 'whatsapp'
                    ? 'Nigerian numbers starting with 0 are converted to +234 automatically.'
                    : cr.destination_type === 'phone'
                    ? 'Nigerian numbers are converted to +234 and opened with tel:.'
                    : 'Opened with mailto:.'}
                </p>
              </div>
              <div>
                <label className={labelCls}>Image <span className="text-zinc-500 normal-case tracking-normal font-normal">(optional, https)</span></label>
                <div className="flex gap-2">
                  <input className={inputCls} value={cr.image_url} onChange={(e) => setCr('image_url', e.target.value)} placeholder="https://res.cloudinary.com/…" />
                  <button type="button" className={btnGhost + ' shrink-0'} onClick={handleUpload} disabled={uploading}>
                    {uploading ? 'Uploading…' : 'Upload'}
                  </button>
                </div>
                <p className="text-[10px] text-zinc-500 mt-1">Video creatives are not supported yet.</p>
              </div>
            </div>

            {/* Preview */}
            <div className="lg:col-span-2">
              <p className={labelCls}>Preview</p>
              <div className="rounded-2xl bg-zinc-50 text-zinc-900 border-2 border-zinc-200 overflow-hidden">
                {cr.image_url && (
                  <img src={cr.image_url} alt="" className="w-full h-32 object-cover bg-zinc-100" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
                )}
                <div className="p-4">
                  <p className="text-[9px] font-bold uppercase tracking-[0.15em] mb-1 text-zinc-500">
                    {form.kind === 'house' ? 'From Five9' : 'Sponsored'}
                  </p>
                  <p className="text-sm font-bold leading-tight mb-1 break-words">{cr.title || 'Ad title appears here'}</p>
                  <p className="text-xs text-zinc-600 leading-relaxed break-words">{cr.body || 'Short supporting line shown beneath the title.'}</p>
                  <span className="mt-3 inline-block rounded-full bg-zinc-900 text-white px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider break-words max-w-full">
                    {cr.cta_text || 'Learn More'}
                  </span>
                </div>
              </div>
              <p className="text-[10px] text-zinc-500 mt-2 leading-relaxed">
                Containers rotate up to 5 eligible ads every 8 seconds while in view. Paid and legacy campaigns rank before house promos.
              </p>
            </div>
          </div>
        </section>

        {/* ── Targeting ── */}
        <section>
          <h4 className="text-xs font-bold text-white uppercase tracking-[0.15em] mb-3">Targeting</h4>
          <TargetingEditor value={form.targeting} onChange={setTargeting} />
        </section>

        {/* ── Review note ── */}
        <section>
          <label className={labelCls}>Internal review note <span className="text-zinc-500 normal-case tracking-normal font-normal">(optional)</span></label>
          <textarea rows={2} className={inputCls + ' resize-none'} value={form.review_note || ''} onChange={(e) => set('review_note', e.target.value)} maxLength={500} placeholder="Only visible to admins" />
        </section>
      </div>

      <div className="mt-6 pt-4 border-t border-zinc-800 flex flex-wrap items-center justify-end gap-2 sticky bottom-0 bg-zinc-900/95 backdrop-blur py-3 -mx-6 px-6 -mb-5 rounded-b-2xl">
        <button type="button" className={btnGhost} onClick={onClose} disabled={saving}>Cancel</button>
        <button type="button" className={btnGhost} onClick={() => submit('draft')} disabled={saving}>
          {saving ? 'Saving…' : isNew ? 'Save as draft' : 'Save changes'}
        </button>
        {canPublish && (
          <>
            <button type="button" className={btnGhost} onClick={() => submit('review')} disabled={saving}>
              Save &amp; submit for review
            </button>
            <button type="button" className={btnPrimary} onClick={() => submit('publish')} disabled={saving}>
              Save &amp; publish (activate now)
            </button>
          </>
        )}
      </div>
    </Modal>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Package row
// ─────────────────────────────────────────────────────────────────────────────
function PackageRow({ pkg, onSave, onDelete }) {
  const [draft, setDraft] = useState({
    name: pkg.name || '',
    duration_days: pkg.duration_days ?? '',
    price_naira: koboToNaira(pkg.price_kobo),
    active: pkg.active !== false,
    sort_order: pkg.sort_order ?? 0,
  });
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    await onSave({
      action: 'save_package',
      id: pkg.id,
      name: draft.name,
      duration_days: Number(draft.duration_days),
      price_kobo: nairaToKobo(draft.price_naira),
      active: !!draft.active,
      sort_order: Number(draft.sort_order) || 0,
    });
    setBusy(false);
  };

  return (
    <div className="rounded-xl border border-zinc-800 bg-zinc-950/40 p-4">
      <div className="grid grid-cols-2 lg:grid-cols-12 gap-3 items-end">
        <div className="col-span-2 lg:col-span-3">
          <label className={labelCls}>Name</label>
          <input className={inputCls} value={draft.name} onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))} />
        </div>
        <div className="lg:col-span-2">
          <label className={labelCls}>Days</label>
          <input type="number" min="1" className={inputCls} value={draft.duration_days} onChange={(e) => setDraft((d) => ({ ...d, duration_days: e.target.value }))} />
        </div>
        <div className="lg:col-span-3">
          <label className={labelCls}>Price (₦)</label>
          <input type="number" min="0" step="50" className={inputCls} value={draft.price_naira} onChange={(e) => setDraft((d) => ({ ...d, price_naira: e.target.value }))} />
        </div>
        <div className="lg:col-span-1">
          <label className={labelCls}>Order</label>
          <input type="number" className={inputCls} value={draft.sort_order} onChange={(e) => setDraft((d) => ({ ...d, sort_order: e.target.value }))} />
        </div>
        <div className="lg:col-span-1">
          <label className={labelCls}>Active</label>
          <input type="checkbox" className="w-4 h-4 accent-green-500 mb-2.5" checked={draft.active} onChange={(e) => setDraft((d) => ({ ...d, active: e.target.checked }))} />
        </div>
        <div className="col-span-2 lg:col-span-2 flex gap-2 justify-end">
          <button type="button" className={btnPrimary} onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
          <button type="button" className={btnDanger} onClick={() => onDelete(pkg.id)} disabled={busy}>Delete</button>
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Main component
// ─────────────────────────────────────────────────────────────────────────────
export default function AdsTab() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [section, setSection] = useState('campaigns');
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState('');
  const [modal, setModal] = useState(null); // { type:'campaign', initial } | { type:'reject', campaign }
  const [confirmAction, setConfirmAction] = useState(null);

  // Ad-free lookup + grant
  const [adFreeSlug, setAdFreeSlug] = useState('');
  const [adFreeLookup, setAdFreeLookup] = useState(null);
  const [adFreeLookupLoading, setAdFreeLookupLoading] = useState(false);
  const [grantForm, setGrantForm] = useState({ slug: '', days: 30, method: 'comp', amount_naira: '', note: '' });
  const [adFreeBusy, setAdFreeBusy] = useState(false);
  const [adFreeError, setAdFreeError] = useState('');

  // Restrictions
  const [restrForm, setRestrForm] = useState({ type: 'keyword', value: '', note: '' });
  const [restrBusy, setRestrBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch('/.netlify/functions/admin-ads?action=bootstrap', { credentials: 'same-origin' });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.ok === false) throw new Error(json.error || `Failed to load (${res.status})`);
      setData(json);
      setError('');
    } catch (e) {
      setError(e.message || 'Could not load ad data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const post = useCallback(async (payload) => {
    const res = await fetch('/.netlify/functions/admin-ads', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': getCsrfToken() },
      body: JSON.stringify(payload),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || json.ok === false) throw new Error(json.error || `Request failed (${res.status})`);
    return json;
  }, []);

  const campaigns = data?.campaigns || [];
  const packages = data?.packages || [];
  const advertisers = data?.advertisers || [];
  const restrictions = data?.restrictions || [];
  const orders = data?.orders || [];
  const summary = data?.summary || { activeCampaigns: 0, pendingReview: 0, impressionsToday: 0 };

  const filteredCampaigns = useMemo(() => {
    const q = search.trim().toLowerCase();
    return campaigns.filter((c) => {
      if (statusFilter !== 'all' && c.status !== statusFilter) return false;
      if (!q) return true;
      const hay = `${c.name} ${c.advertiser?.email || ''} ${c.advertiser?.company || ''} ${c.creative?.title || ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [campaigns, statusFilter, search]);

  const totals = useMemo(() => {
    return campaigns.reduce((acc, c) => {
      acc.naive += Number(c.stats?.naive || 0);
      acc.viewable += Number(c.stats?.viewable || 0);
      acc.clicks += Number(c.stats?.clicks || 0);
      return acc;
    }, { naive: 0, viewable: 0, clicks: 0 });
  }, [campaigns]);

  const setStatus = async (campaign, status, extra = {}) => {
    setBusyId(campaign.id);
    setNotice('');
    setError('');
    try {
      await post({ action: 'set_status', id: campaign.id, status, ...extra });
      setNotice(`“${campaign.name}” → ${STATUS_META[status]?.label || status}.`);
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusyId('');
    }
  };

  const deleteCampaign = async (campaign) => {
    setBusyId(campaign.id);
    setError('');
    try {
      await post({ action: 'delete_campaign', id: campaign.id });
      setNotice(`Deleted “${campaign.name}”.`);
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusyId('');
    }
  };

  const lookupAdFree = async (slugOverride) => {
    const slug = (slugOverride ?? adFreeSlug).trim();
    if (!slug) return;
    setAdFreeLookupLoading(true);
    setAdFreeError('');
    try {
      const res = await fetch(`/.netlify/functions/admin-ads?action=ad_free_lookup&slug=${encodeURIComponent(slug)}`, { credentials: 'same-origin' });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.ok === false) throw new Error(json.error || 'Lookup failed');
      setAdFreeLookup({ ...json, checkedAt: Date.now() });
      setGrantForm((f) => ({ ...f, slug }));
    } catch (e) {
      setAdFreeLookup(null);
      setAdFreeError(e.message);
    } finally {
      setAdFreeLookupLoading(false);
    }
  };

  const submitGrant = async (e) => {
    e.preventDefault();
    setAdFreeBusy(true);
    setAdFreeError('');
    setNotice('');
    try {
      const payload = {
        action: 'grant_ad_free',
        slug: grantForm.slug,
        days: Number(grantForm.days),
        method: grantForm.method,
        note: grantForm.note || undefined,
      };
      if (grantForm.method === 'offline') payload.amount_kobo = nairaToKobo(grantForm.amount_naira);
      const res = await post(payload);
      setNotice(`Ad-free ${grantForm.method} grant for ${grantForm.slug}: active until ${fmtWat(res.ad_free_until, false)}.`);
      await lookupAdFree(grantForm.slug);
      await load();
    } catch (err) {
      setAdFreeError(err.message);
    } finally {
      setAdFreeBusy(false);
    }
  };

  const revokeAdFree = async (slug) => {
    setAdFreeBusy(true);
    setAdFreeError('');
    setNotice('');
    try {
      await post({ action: 'revoke_ad_free', slug });
      setNotice(`Ad-free revoked for ${slug}.`);
      await lookupAdFree(slug);
      await load();
    } catch (err) {
      setAdFreeError(err.message);
    } finally {
      setAdFreeBusy(false);
    }
  };

  const saveRestriction = async (e) => {
    e.preventDefault();
    if (!restrForm.value.trim()) return;
    setRestrBusy(true);
    setError('');
    setNotice('');
    try {
      await post({ action: 'save_restriction', type: restrForm.type, value: restrForm.value.trim(), note: restrForm.note || undefined });
      setRestrForm({ type: restrForm.type, value: '', note: '' });
      setNotice('Restriction saved. Match is blocked on the next campaign save.');
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setRestrBusy(false);
    }
  };

  const deleteRestriction = async (r) => {
    setRestrBusy(true);
    setError('');
    try {
      await post({ action: 'delete_restriction', id: r.id });
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setRestrBusy(false);
    }
  };

  const saveNewPackage = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setError('');
    setNotice('');
    try {
      await post({
        action: 'save_package',
        name: fd.get('name'),
        duration_days: Number(fd.get('duration_days')),
        price_kobo: nairaToKobo(fd.get('price_naira')),
        active: true,
        sort_order: Number(fd.get('sort_order')) || 0,
      });
      e.target.reset();
      setNotice('Package added.');
      await load();
    } catch (err) {
      setError(err.message);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <div className="w-7 h-7 border-2 border-zinc-700 border-t-white rounded-full animate-spin" />
      </div>
    );
  }

  const activeAdFreeUntil = adFreeLookup?.business?.ad_free_until;
  const adFreeActive =
    !!activeAdFreeUntil && new Date(activeAdFreeUntil).getTime() > (adFreeLookup?.checkedAt || 0);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-white tracking-tight">Ads</h2>
          <p className="text-sm text-zinc-400 mt-1">
            Admin-sold campaigns, flat packages, ad-free add-on and moderation policy. Websites are free; ads keep them free.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={btnPrimary} onClick={() => setModal({ type: 'campaign', initial: emptyCampaignForm('paid') })}>
            + New campaign
          </button>
          <button type="button" className={btnGhost} onClick={() => setModal({ type: 'campaign', initial: emptyCampaignForm('house') })}>
            + New house promo
          </button>
          <button type="button" className={btnGhost} onClick={() => load()}>Refresh</button>
        </div>
      </div>

      <Notice tone="error" onClose={() => setError('')}>{error}</Notice>
      <Notice tone="success" onClose={() => setNotice('')}>{notice}</Notice>

      {/* Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        {[
          ['Active campaigns', summary.activeCampaigns],
          ['Pending review', summary.pendingReview],
          ['Impressions today', Number(summary.impressionsToday || 0).toLocaleString()],
          ['All-time impressions', totals.naive.toLocaleString()],
          ['All-time clicks', `${totals.clicks.toLocaleString()} · CTR ${totals.naive ? ((totals.clicks / totals.naive) * 100).toFixed(2) : '0.00'}%`],
        ].map(([label, value]) => (
          <div key={label} className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4">
            <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-zinc-500">{label}</p>
            <p className="text-xl font-bold text-white mt-1.5 tabular-nums">{value}</p>
          </div>
        ))}
      </div>

      {/* Section tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-zinc-800 pb-3">
        {[
          ['campaigns', 'Campaigns'],
          ['packages', 'Packages'],
          ['adfree', 'Ad-free'],
          ['restrictions', 'Restrictions'],
        ].map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setSection(id)}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition-colors ${
              section === id ? 'bg-white text-zinc-900' : 'text-zinc-400 hover:text-white hover:bg-zinc-800/60'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* ── CAMPAIGNS ── */}
      {section === 'campaigns' && (
        <div className="space-y-4">
          <div className="flex flex-col md:flex-row gap-3 md:items-center">
            <input
              className={`${inputCls} md:max-w-xs`}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, advertiser, creative…"
            />
            <div className="flex flex-wrap gap-1.5">
              {['all', 'draft', 'pending_review', 'approved', 'active', 'paused', 'rejected', 'ended'].map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setStatusFilter(s)}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors ${
                    statusFilter === s
                      ? 'bg-zinc-700 text-white border-zinc-600'
                      : 'bg-zinc-900 text-zinc-400 border-zinc-800 hover:text-white'
                  }`}
                >
                  {s === 'all' ? 'All' : STATUS_META[s]?.label || s}
                  {s !== 'all' ? ` (${campaigns.filter((c) => c.status === s).length})` : ` (${campaigns.length})`}
                </button>
              ))}
            </div>
          </div>

          {filteredCampaigns.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-zinc-800 p-10 text-center text-sm text-zinc-500">
              No campaigns match. Create one to get started; house promos fill spare slots automatically.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredCampaigns.map((c) => {
                const cr = c.creative || {};
                const st = c.stats || { naive: 0, viewable: 0, clicks: 0, ctr: 0 };
                const busy = busyId === c.id;
                return (
                  <div key={c.id} className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4 sm:p-5">
                    <div className="flex flex-col lg:flex-row gap-4">
                      {/* Creative thumbnail */}
                      <div className="w-full lg:w-36 shrink-0">
                        <div className="rounded-xl border border-zinc-800 bg-zinc-950/60 overflow-hidden">
                          {cr.image_url ? (
                            <img src={cr.image_url} alt="" className="w-full h-24 object-cover" loading="lazy" />
                          ) : (
                            <div className="w-full h-24 flex items-center justify-center text-[10px] text-zinc-600 uppercase tracking-widest">
                              {c.kind === 'house' ? 'House promo' : 'No image'}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Main info */}
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
                          <StatusBadge status={c.status} />
                          <Badge className="bg-zinc-800 text-zinc-300 border-zinc-700">{KIND_LABELS[c.kind] || c.kind}</Badge>
                          {c.package_name && (
                            <Badge className="bg-zinc-800 text-zinc-300 border-zinc-700">{c.package_name}</Badge>
                          )}
                          <Badge className={
                            c.payment_status === 'paid' || c.payment_status === 'offline' || c.payment_status === 'comp'
                              ? 'bg-green-500/10 text-green-300 border-green-500/25'
                              : 'bg-yellow-500/10 text-yellow-300 border-yellow-500/25'
                          }>
                            {c.payment_status || 'unpaid'}{c.price_kobo ? ` · ${fmtNaira(c.price_kobo)}` : ''}
                          </Badge>
                          {c.payment_method && <span className="text-[10px] text-zinc-500 uppercase tracking-wider">{c.payment_method}</span>}
                        </div>

                        <h3 className="text-sm font-bold text-white truncate">{c.name}</h3>
                        <p className="text-xs text-zinc-400 mt-0.5 line-clamp-2">
                          <span className="text-zinc-500">Creative:</span> {cr.title || '-'}
                          {cr.body ? ` - ${cr.body}` : ''}
                        </p>
                        <p className="text-[11px] text-zinc-500 mt-1">
                          {c.advertiser ? `Advertiser: ${c.advertiser.email}${c.advertiser.company ? ` (${c.advertiser.company})` : ''}` : 'No advertiser account'}
                          {' · '}Flight: {fmtWat(c.starts_at)} → {c.ends_at ? fmtWat(c.ends_at) : 'open'}
                          {c.duration_days ? ` · ${c.duration_days}d` : ''}
                        </p>
                        {c.rejection_reason && c.status === 'rejected' && (
                          <p className="text-[11px] text-red-300 mt-1">Rejected: {c.rejection_reason}</p>
                        )}

                        {/* Stats */}
                        <div className="mt-3 grid grid-cols-2 sm:grid-cols-5 gap-2">
                          {[
                            ['Impr. (naive)', st.naive],
                            ['Viewable', st.viewable],
                            ['Clicks', st.clicks],
                            ['CTR', `${Number(st.ctr || 0).toFixed(2)}%`],
                            ['Today', st.today_naive],
                          ].map(([l, v]) => (
                            <div key={l} className="rounded-lg bg-zinc-950/50 border border-zinc-800 px-2.5 py-1.5">
                              <p className="text-[9px] uppercase tracking-wider text-zinc-500 font-bold">{l}</p>
                              <p className="text-xs font-bold text-zinc-100 tabular-nums mt-0.5">{Number(v || 0).toLocaleString()}</p>
                            </div>
                          ))}
                        </div>
                        <p className="text-[10px] text-zinc-600 mt-1.5">
                          7-day: {Number(st.last7_naive || 0).toLocaleString()} impr · {Number(st.last7_viewable || 0).toLocaleString()} viewable · {Number(st.last7_clicks || 0).toLocaleString()} clicks
                        </p>
                      </div>

                      {/* Actions */}
                      <div className="flex flex-wrap lg:flex-col gap-1.5 lg:w-40 shrink-0">
                        <button type="button" className={btnGhost} onClick={() => setModal({ type: 'campaign', initial: campaignToForm(c) })} disabled={busy}>
                          Edit
                        </button>
                        {c.status === 'draft' && (
                          <button type="button" className={btnPrimary} onClick={() => setStatus(c, 'activate')} disabled={busy}>Publish &amp; activate</button>
                        )}
                        {c.status === 'pending_review' && (
                          <>
                            <button type="button" className={btnPrimary} onClick={() => setStatus(c, 'approve')} disabled={busy}>Approve</button>
                            <button type="button" className={btnGhost} onClick={() => setStatus(c, 'activate')} disabled={busy}>Activate directly</button>
                          </>
                        )}
                        {c.status === 'approved' && (
                          <button type="button" className={btnPrimary} onClick={() => setStatus(c, 'activate')} disabled={busy}>Activate</button>
                        )}
                        {c.status === 'active' && (
                          <button type="button" className={btnGhost} onClick={() => setStatus(c, 'pause')} disabled={busy}>Pause</button>
                        )}
                        {c.status === 'paused' && (
                          <button type="button" className={btnPrimary} onClick={() => setStatus(c, 'resume')} disabled={busy}>Resume</button>
                        )}
                        {['pending_review', 'approved', 'draft'].includes(c.status) && (
                          <button type="button" className={btnDanger} onClick={() => setModal({ type: 'reject', campaign: c })} disabled={busy}>Reject…</button>
                        )}
                        {['active', 'paused', 'approved', 'pending_review'].includes(c.status) && (
                          <button
                            type="button"
                            className={btnDanger}
                            onClick={() =>
                              setConfirmAction({
                                title: `End “${c.name}” now?`,
                                description: 'The campaign stops serving immediately and moves to Ended.',
                                confirmLabel: 'End campaign',
                                onConfirm: () => setStatus(c, 'end'),
                              })
                            }
                            disabled={busy}
                          >
                            End
                          </button>
                        )}
                        {['draft', 'rejected', 'ended'].includes(c.status) && c.kind !== 'legacy' && (
                          <button
                            type="button"
                            className={btnGhost}
                            onClick={() =>
                              setConfirmAction({
                                title: `Delete “${c.name}”?`,
                                description: 'This cannot be undone.',
                                confirmLabel: 'Delete campaign',
                                onConfirm: () => deleteCampaign(c),
                              })
                            }
                            disabled={busy}
                          >
                            Delete
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ── PACKAGES ── */}
      {section === 'packages' && (
        <div className="space-y-4">
          <Notice tone="info">
            Flat packages: 7 / 14 / 30 days (seeded at ₦0). Set real prices here. The price and duration are snapshotted on each campaign at sale time, so changing a package never alters live campaigns.
          </Notice>
          <div className="space-y-2.5">
            {packages.map((p) => (
              <PackageRow
                key={`${p.id}:${p.name}:${p.price_kobo}:${p.duration_days}:${p.active}:${p.sort_order}`}
                pkg={p}
                onSave={async (payload) => {
                  setError(''); setNotice('');
                  try { await post(payload); setNotice('Package saved.'); await load(); }
                  catch (err) { setError(err.message); }
                }}
                onDelete={(id) =>
                  setConfirmAction({
                    title: 'Delete this package?',
                    description: 'Existing campaigns keep their snapshot.',
                    confirmLabel: 'Delete package',
                    onConfirm: async () => {
                      setError(''); setNotice('');
                      try { await post({ action: 'delete_package', id }); setNotice('Package deleted.'); await load(); }
                      catch (err) { setError(err.message); }
                    },
                  })
                }
              />
            ))}
          </div>

          <form onSubmit={saveNewPackage} className="rounded-2xl border border-dashed border-zinc-700 p-4 space-y-3">
            <h4 className="text-xs font-bold text-white uppercase tracking-[0.15em]">Add package</h4>
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 items-end">
              <div className="col-span-2 lg:col-span-2">
                <label className={labelCls}>Name</label>
                <input name="name" required className={inputCls} placeholder="e.g. 30 Days - Standard" />
              </div>
              <div>
                <label className={labelCls}>Days</label>
                <input name="duration_days" type="number" min="1" required className={inputCls} placeholder="30" />
              </div>
              <div>
                <label className={labelCls}>Price (₦)</label>
                <input name="price_naira" type="number" min="0" step="50" required className={inputCls} placeholder="0" />
              </div>
              <div className="flex gap-2">
                <div className="flex-1">
                  <label className={labelCls}>Order</label>
                  <input name="sort_order" type="number" className={inputCls} placeholder="0" />
                </div>
                <button type="submit" className={btnPrimary + ' h-[38px]'}>Add</button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* ── AD-FREE ── */}
      {section === 'adfree' && (
        <div className="space-y-5">
          <Notice tone="info">
            The ad-free add-on (₦1,000 / 30 days) is paid by every business via Paystack or granted by admin here. While active, every ad container on that business’s pages is hidden, including partner ads and Google AdSense. The Five9 attribution strip stays. Ads auto-restore on expiry. <code className="text-zinc-300">ads_enabled = false</code> is an admin-only kill switch that suppresses ads permanently (until re-enabled).
          </Notice>
          <Notice tone="error" onClose={() => setAdFreeError('')}>{adFreeError}</Notice>

          <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5">
            <h4 className="text-xs font-bold text-white uppercase tracking-[0.15em] mb-3">Look up a business</h4>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                className={inputCls + ' sm:max-w-sm'}
                value={adFreeSlug}
                onChange={(e) => setAdFreeSlug(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); lookupAdFree(); } }}
                placeholder="Business slug (e.g. glow-salon)"
              />
              <button type="button" className={btnPrimary} onClick={() => lookupAdFree()} disabled={adFreeLookupLoading || !adFreeSlug.trim()}>
                {adFreeLookupLoading ? 'Looking up…' : 'Look up'}
              </button>
            </div>

            {adFreeLookup && (
              <div className="mt-4 rounded-xl border border-zinc-800 bg-zinc-950/50 p-4">
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                  <div>
                    <p className="text-sm font-bold text-white">
                      {adFreeLookup.business.name}{' '}
                      <span className="text-zinc-500 font-normal">/{adFreeLookup.business.slug}</span>
                    </p>
                    <p className="text-xs text-zinc-400 mt-0.5">
                      {[adFreeLookup.business.city, adFreeLookup.business.state].filter(Boolean).join(', ') || 'No state/city set'}
                      {adFreeLookup.business.email ? ` · ${adFreeLookup.business.email}` : ''}
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5 mt-2">
                      <Badge className={adFreeActive ? 'bg-green-500/15 text-green-300 border-green-500/30' : 'bg-zinc-800 text-zinc-400 border-zinc-700'}>
                        {adFreeActive ? 'Ad-free active' : 'Ads showing'}
                      </Badge>
                      {adFreeLookup.business.ad_free_until && (
                        <span className="text-[11px] text-zinc-400">Ad-free until {fmtWat(adFreeLookup.business.ad_free_until)} WAT</span>
                      )}
                      {adFreeLookup.business.ads_enabled === false && (
                        <Badge className="bg-red-500/15 text-red-300 border-red-500/30">Kill switch off (ads_enabled=false)</Badge>
                      )}
                      {adFreeLookup.business.active === false && (
                        <Badge className="bg-zinc-800 text-zinc-400 border-zinc-700">Business inactive</Badge>
                      )}
                    </div>
                  </div>
                  {adFreeActive && (
                    <button
                      type="button"
                      className={btnDanger}
                      onClick={() =>
                        setConfirmAction({
                          title: `Revoke ad-free for “${adFreeLookup.business.slug}”?`,
                          description: 'Ads will start showing again immediately.',
                          confirmLabel: 'Revoke ad-free',
                          onConfirm: () => revokeAdFree(adFreeLookup.business.slug),
                        })
                      }
                      disabled={adFreeBusy}
                    >
                      Revoke ad-free now
                    </button>
                  )}
                </div>

                {adFreeLookup.orders?.length > 0 && (
                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full text-left text-[11px] text-zinc-300">
                      <thead className="text-[10px] uppercase tracking-wider text-zinc-500 border-b border-zinc-800">
                        <tr>
                          <th className="py-1.5 pr-3">Status</th>
                          <th className="py-1.5 pr-3">Method</th>
                          <th className="py-1.5 pr-3">Amount</th>
                          <th className="py-1.5 pr-3">Days</th>
                          <th className="py-1.5 pr-3">Window (WAT)</th>
                          <th className="py-1.5 pr-3">Reference / note</th>
                        </tr>
                      </thead>
                      <tbody>
                        {adFreeLookup.orders.map((o) => (
                          <tr key={o.id} className="border-b border-zinc-800/60 last:border-0">
                            <td className="py-1.5 pr-3 capitalize">{o.status}</td>
                            <td className="py-1.5 pr-3">{o.payment_method || o.method || '-'}</td>
                            <td className="py-1.5 pr-3 tabular-nums">{o.amount_kobo ? fmtNaira(o.amount_kobo) : '-'}</td>
                            <td className="py-1.5 pr-3 tabular-nums">{o.duration_days}</td>
                            <td className="py-1.5 pr-3 whitespace-nowrap">{fmtWat(o.starts_at, false)} → {o.ends_at ? fmtWat(o.ends_at, false) : '-'}</td>
                            <td className="py-1.5 pr-3 text-zinc-500">
                              <span className="font-mono">{o.paystack_reference || '-'}</span>
                              {o.note ? <span className="block text-zinc-500">{o.note}</span> : null}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Grant form */}
          <form onSubmit={submitGrant} className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5 space-y-4">
            <h4 className="text-xs font-bold text-white uppercase tracking-[0.15em]">Grant ad-free (offline payment or comp)</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
              <div>
                <label className={labelCls}>Business slug *</label>
                <input className={inputCls} required value={grantForm.slug} onChange={(e) => setGrantForm((f) => ({ ...f, slug: e.target.value }))} placeholder="glow-salon" />
              </div>
              <div>
                <label className={labelCls}>Days *</label>
                <input type="number" min="1" max="730" required className={inputCls} value={grantForm.days} onChange={(e) => setGrantForm((f) => ({ ...f, days: e.target.value }))} />
              </div>
              <div>
                <label className={labelCls}>Type</label>
                <select className={inputCls} value={grantForm.method} onChange={(e) => setGrantForm((f) => ({ ...f, method: e.target.value }))}>
                  <option value="comp">Comp (free)</option>
                  <option value="offline">Offline payment received</option>
                </select>
              </div>
              <div>
                <label className={labelCls}>Amount received (₦)</label>
                <input
                  type="number"
                  min="0"
                  step="50"
                  className={inputCls}
                  value={grantForm.amount_naira}
                  onChange={(e) => setGrantForm((f) => ({ ...f, amount_naira: e.target.value }))}
                  placeholder={grantForm.method === 'offline' ? '1000' : 'Not needed for comp'}
                  disabled={grantForm.method !== 'offline'}
                />
              </div>
              <div>
                <label className={labelCls}>Note</label>
                <input className={inputCls} value={grantForm.note} onChange={(e) => setGrantForm((f) => ({ ...f, note: e.target.value }))} placeholder="e.g. Bank transfer 28 Dec" maxLength={500} />
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button type="submit" className={btnPrimary} disabled={adFreeBusy || !grantForm.slug.trim()}>
                {adFreeBusy ? 'Working…' : 'Grant ad-free'}
              </button>
              <p className="text-[11px] text-zinc-500">
                Extends from the current end date if already active. No automatic refunds; use Revoke to end early.
              </p>
            </div>
          </form>

          {/* Recent orders */}
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5">
            <h4 className="text-xs font-bold text-white uppercase tracking-[0.15em] mb-3">Recent ad-free orders</h4>
            {orders.length === 0 ? (
              <p className="text-xs text-zinc-500">No ad-free orders yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[11px] text-zinc-300">
                  <thead className="text-[10px] uppercase tracking-wider text-zinc-500 border-b border-zinc-800">
                    <tr>
                      <th className="py-1.5 pr-3">Created (WAT)</th>
                      <th className="py-1.5 pr-3">Business</th>
                      <th className="py-1.5 pr-3">Status</th>
                      <th className="py-1.5 pr-3">Method</th>
                      <th className="py-1.5 pr-3">Amount</th>
                      <th className="py-1.5 pr-3">Days</th>
                      <th className="py-1.5 pr-3">Granted by / ref</th>
                    </tr>
                  </thead>
                  <tbody>
                    {orders.slice(0, 40).map((o) => (
                      <tr key={o.id} className="border-b border-zinc-800/60 last:border-0">
                        <td className="py-1.5 pr-3 whitespace-nowrap">{fmtWat(o.created_at)}</td>
                        <td className="py-1.5 pr-3">
                          <button type="button" className="text-blue-300 hover:underline" onClick={() => { setAdFreeSlug(o.business_slug); lookupAdFree(o.business_slug); }}>
                            {o.business_slug}
                          </button>
                        </td>
                        <td className="py-1.5 pr-3 capitalize">{o.status}</td>
                        <td className="py-1.5 pr-3">{o.payment_method || o.method || '-'}</td>
                        <td className="py-1.5 pr-3 tabular-nums">{o.amount_kobo ? fmtNaira(o.amount_kobo) : '-'}</td>
                        <td className="py-1.5 pr-3 tabular-nums">{o.duration_days}</td>
                        <td className="py-1.5 pr-3 text-zinc-500">{o.granted_by || o.paystack_reference || '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── RESTRICTIONS ── */}
      {section === 'restrictions' && (
        <div className="space-y-5">
          <Notice tone="info">
            Moderation policy owned by Five9. Campaigns matching an active restricted keyword (in name/title/body/CTA) or destination domain are blocked from saving/activating. House campaigns are exempt.
          </Notice>
          <form onSubmit={saveRestriction} className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5">
            <h4 className="text-xs font-bold text-white uppercase tracking-[0.15em] mb-3">Add restriction</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
              <div>
                <label className={labelCls}>Type</label>
                <select className={inputCls} value={restrForm.type} onChange={(e) => setRestrForm((f) => ({ ...f, type: e.target.value }))}>
                  <option value="keyword">Keyword / phrase</option>
                  <option value="domain">Destination domain</option>
                </select>
              </div>
              <div>
                <label className={labelCls}>Value *</label>
                <input
                  className={inputCls}
                  required
                  value={restrForm.value}
                  onChange={(e) => setRestrForm((f) => ({ ...f, value: e.target.value }))}
                  placeholder={restrForm.type === 'keyword' ? 'e.g. gambling' : 'e.g. bet9ja.com'}
                />
              </div>
              <div>
                <label className={labelCls}>Note</label>
                <input className={inputCls} value={restrForm.note} onChange={(e) => setRestrForm((f) => ({ ...f, note: e.target.value }))} placeholder="Why it's restricted" />
              </div>
              <button type="submit" className={btnPrimary + ' h-[38px]'} disabled={restrBusy || !restrForm.value.trim()}>
                {restrBusy ? 'Saving…' : 'Add restriction'}
              </button>
            </div>
          </form>

          <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5">
            <h4 className="text-xs font-bold text-white uppercase tracking-[0.15em] mb-3">Active policy list ({restrictions.length})</h4>
            {restrictions.length === 0 ? (
              <p className="text-xs text-zinc-500">No restrictions yet. Add keywords or domains that must never appear in paid ads.</p>
            ) : (
              <div className="space-y-2">
                {restrictions.map((r) => (
                  <div key={r.id} className="flex items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-950/40 px-3 py-2.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <Badge className={r.type === 'domain' ? 'bg-purple-500/15 text-purple-300 border-purple-500/30' : 'bg-blue-500/15 text-blue-300 border-blue-500/30'}>
                        {r.type}
                      </Badge>
                      <span className="text-xs font-semibold text-white truncate">{r.value}</span>
                      {r.active === false && <Badge className="bg-zinc-800 text-zinc-400 border-zinc-700">Inactive</Badge>}
                      {r.note && <span className="text-[11px] text-zinc-500 truncate">· {r.note}</span>}
                    </div>
                    <button type="button" className={btnDanger} onClick={() => deleteRestriction(r)} disabled={restrBusy}>Remove</button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── Modals ── */}
      {modal?.type === 'campaign' && (
        <CampaignFormModal
          initial={modal.initial}
          packages={packages}
          advertisers={advertisers}
          onClose={() => setModal(null)}
          onSaved={async () => { await load(); }}
        />
      )}

      {modal?.type === 'reject' && (
        <RejectModal
          campaign={modal.campaign}
          onClose={() => setModal(null)}
          onConfirm={async (reason) => {
            await setStatus(modal.campaign, 'reject', { reason });
            setModal(null);
          }}
        />
      )}

      {confirmAction && (
        <ConfirmDialog
          open
          onClose={() => setConfirmAction(null)}
          onConfirm={confirmAction.onConfirm}
          title={confirmAction.title}
          description={confirmAction.description}
          confirmLabel={confirmAction.confirmLabel}
          tone={confirmAction.tone || 'danger'}
        />
      )}
    </div>
  );
}

function RejectModal({ campaign, onClose, onConfirm }) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <Modal
      title={`Reject “${campaign.name}”`}
      eyebrow="Campaign moderation"
      onClose={onClose}
      theme="dark"
      size="md"
      bodyClassName="px-5 sm:px-6 py-5"
    >
      <p className="text-xs text-zinc-400 mb-3 leading-relaxed">
        Give a short reason. Live creative edits re-enter review; a rejected campaign can be edited and resubmitted.
      </p>
      <textarea
        rows={3}
        className={inputCls + ' resize-none'}
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        placeholder="e.g. Unsubstantiated health claim in body copy"
        maxLength={500}
      />
      <div className="mt-4 flex justify-end gap-2">
        <button type="button" className={btnGhost} onClick={onClose} disabled={busy}>Cancel</button>
        <button
          type="button"
          className={btnDanger}
          disabled={busy}
          onClick={async () => { setBusy(true); await onConfirm(reason.trim() || 'Rejected by admin'); }}
        >
          {busy ? 'Rejecting…' : 'Reject campaign'}
        </button>
      </div>
    </Modal>
  );
}
