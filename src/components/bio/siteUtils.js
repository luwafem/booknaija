// src/components/bio/siteUtils.js
// Small shared helpers for the default business site layout.

export function formatWhatsAppNumber(num) {
  if (!num) return '';
  let digits = String(num).replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) digits = '234' + digits.slice(1);
  return digits;
}

export function getInitials(name) {
  if (!name) return '';
  return String(name)
    .trim()
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

// Pick a readable text colour for content placed on top of the accent colour.
export function onAccent(hex, dark = '#0a0a0a', light = '#ffffff') {
  if (!hex || !String(hex).startsWith('#') || String(hex).length < 7) return dark;
  const value = String(hex);
  const r = parseInt(value.slice(1, 3), 16);
  const g = parseInt(value.slice(3, 5), 16);
  const b = parseInt(value.slice(5, 7), 16);
  if ([r, g, b].some((part) => Number.isNaN(part))) return dark;
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.62 ? dark : light;
}

export function flattenGalleryImages(gallery) {
  if (!Array.isArray(gallery) || gallery.length === 0) return [];
  if (typeof gallery[0] === 'string') return gallery.filter(Boolean);
  return gallery
    .flatMap((group) => (group && Array.isArray(group.images) ? group.images : []))
    .filter(Boolean);
}

export function buildMapEmbedUrl(biz) {
  if (!biz) return '';
  if (biz.lat && biz.lng) {
    return `https://maps.google.com/maps?q=${biz.lat},${biz.lng}&t=&z=17&ie=UTF8&iwloc=&output=embed`;
  }
  const query = encodeURIComponent([biz.name, biz.location].filter(Boolean).join(' '));
  return `https://maps.google.com/maps?q=${query}&t=&z=15&ie=UTF8&iwloc=&output=embed`;
}

export function buildMapLink(biz) {
  if (!biz) return 'https://www.google.com/maps';
  if (biz.lat && biz.lng) {
    return `https://www.google.com/maps/search/?api=1&query=${biz.lat},${biz.lng}`;
  }
  const query = encodeURIComponent([biz.name, biz.location].filter(Boolean).join(' '));
  return `https://www.google.com/maps/search/?api=1&query=${query}`;
}
