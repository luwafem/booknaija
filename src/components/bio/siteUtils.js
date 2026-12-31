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

function parseHex(hex) {
  if (typeof hex !== 'string') return null;
  let value = hex.trim();
  if (!value.startsWith('#')) return null;
  value = value.slice(1);
  if (value.length === 3) {
    value = value
      .split('')
      .map((char) => char + char)
      .join('');
  }
  if (value.length !== 6 || /[^0-9a-f]/i.test(value)) return null;
  return [
    parseInt(value.slice(0, 2), 16),
    parseInt(value.slice(2, 4), 16),
    parseInt(value.slice(4, 6), 16),
  ];
}

function toHex(rgb) {
  return (
    '#' +
    rgb
      .map((channel) => {
        const clamped = Math.max(0, Math.min(255, Math.round(channel)));
        return clamped.toString(16).padStart(2, '0');
      })
      .join('')
  );
}

function channelLuminance(channel) {
  const value = channel / 255;
  return value <= 0.03928 ? value / 12.92 : Math.pow((value + 0.055) / 1.055, 2.4);
}

function luminance(hex) {
  const rgb = parseHex(hex);
  if (!rgb) return null;
  return (
    0.2126 * channelLuminance(rgb[0]) +
    0.7152 * channelLuminance(rgb[1]) +
    0.0722 * channelLuminance(rgb[2])
  );
}

export function contrastRatio(a, b) {
  const lumA = luminance(a);
  const lumB = luminance(b);
  if (lumA === null || lumB === null) return null;
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + 0.05) / (darker + 0.05);
}

// Pick whichever of two text colours reads better on top of the accent fill.
export function onAccent(hex, dark = '#0a0a0a', light = '#ffffff') {
  const rgb = parseHex(hex);
  if (!rgb) return dark;
  const darkRatio = contrastRatio(hex, dark) ?? 0;
  const lightRatio = contrastRatio(hex, light) ?? 0;
  return darkRatio >= lightRatio ? dark : light;
}

function rgbToHsl([r, g, b]) {
  const red = r / 255;
  const green = g / 255;
  const blue = b / 255;
  const max = Math.max(red, green, blue);
  const min = Math.min(red, green, blue);
  const delta = max - min;
  let h = 0;
  if (delta !== 0) {
    if (max === red) h = ((green - blue) / delta) % 6;
    else if (max === green) h = (blue - red) / delta + 2;
    else h = (red - green) / delta + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  const l = (max + min) / 2;
  const s = delta === 0 ? 0 : delta / (1 - Math.abs(2 * l - 1));
  return [h, s, l];
}

function hslToRgb([h, s, l]) {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let rgb;
  if (h < 60) rgb = [c, x, 0];
  else if (h < 120) rgb = [x, c, 0];
  else if (h < 180) rgb = [0, c, x];
  else if (h < 240) rgb = [0, x, c];
  else if (h < 300) rgb = [x, 0, c];
  else rgb = [c, 0, x];
  return rgb.map((channel) => Math.round((channel + m) * 255));
}

// Keep the owner's accent hue but nudge its lightness darker (on light
// pages) or lighter (on dark pages) until it is readable on the page.
export function readableAccent(hex, isDark = false, background = null) {
  const rgb = parseHex(hex);
  if (!rgb) return hex;
  const surface = background || (isDark ? '#09090b' : '#ffffff');
  const current = toHex(rgb);
  const ratio = contrastRatio(current, surface);
  if (ratio === null || ratio >= 4.5) return current;

  const surfaceLum = luminance(surface) ?? 1;
  const surfaceIsLight = surfaceLum > 0.4;
  const [hue, rawSaturation, rawLightness] = rgbToHsl(rgb);
  // Extremely pale accents go vivid when darkened, so keep saturation in check.
  const saturation =
    rawLightness > 0.88 && rawSaturation > 0.5
      ? Math.min(rawSaturation, 0.62)
      : rawSaturation;
  for (let step = 1; step <= 100; step += 1) {
    const t = step / 100;
    const lightness = surfaceIsLight
      ? rawLightness * (1 - t)
      : rawLightness + (1 - rawLightness) * t;
    const mixed = toHex(hslToRgb([hue, saturation, lightness]));
    if ((contrastRatio(mixed, surface) ?? 0) >= 4.5) return mixed;
  }
  return surfaceIsLight ? '#000000' : '#ffffff';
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
