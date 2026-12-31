// src/components/bio/HeroSection.jsx
// Wide website hero for the default business layout: business name, tagline,
// location/hours chips, primary shop CTA, contact actions and a visual panel
// built from the business logo or gallery images.
import {
  InstagramIcon,
  TikTokIcon,
  PhoneIcon,
  WhatsAppIcon,
  MapPinIcon,
  ClockIcon,
} from '../Icons';
import { flattenGalleryImages, getInitials, onAccent, readableAccent } from './siteUtils';

export default function HeroSection({
  biz,
  accent = '#c8a97e',
  isDark = false,
  waNumber = '',
  primaryLabel = 'Explore',
  primaryTarget = '',
  onNavigate,
  showTrust = false,
}) {
  const images = flattenGalleryImages(biz.gallery);
  const logo = biz.logo || biz.avatar;
  const initials = getInitials(biz.name) || 'F9';
  const accentText = readableAccent(accent, isDark);
  const chipBg = isDark ? 'rgba(255,255,255,0.06)' : '#ffffff';
  const chipBorder = accent + '26';
  const chipText = isDark ? '#e4e4e7' : '#3f3f46';
  const hasSocials = Boolean(biz.socials && (biz.socials.instagram || biz.socials.tiktok));

  return (
    <section
      className="relative overflow-hidden"
      style={{ backgroundColor: isDark ? '#09090b' : accent + '0a' }}
      aria-label={`${biz.name} overview`}
    >
      {/* Decorative rings (accent only, no gradients) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-28 -top-28 h-80 w-80 rounded-full"
        style={{ boxShadow: `0 0 0 1px ${accent}1f` }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-36 -left-24 h-72 w-72 rounded-full"
        style={{ boxShadow: `0 0 0 1px ${accent}14` }}
      />

      <div className="relative mx-auto max-w-7xl px-5 py-12 sm:px-8 sm:py-16 lg:px-12 lg:py-20">
        <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-12">
          {/* Copy + actions */}
          <div className="lg:col-span-7">
            {biz.tagline && (
              <p
                className="mb-4 text-[11px] font-bold uppercase tracking-[0.22em] sm:text-xs"
                style={{ color: accentText }}
              >
                {biz.tagline}
              </p>
            )}

            <h1
              itemProp="name"
              className={`text-4xl font-semibold leading-[1.05] tracking-tight sm:text-5xl lg:text-6xl ${isDark ? 'text-white' : 'text-zinc-900'}`}
            >
              {biz.name}
            </h1>

            {biz.bio && (
              <p
                className={`mt-5 line-clamp-3 max-w-2xl text-sm leading-relaxed sm:text-base ${isDark ? 'text-zinc-300' : 'text-zinc-600'}`}
              >
                {biz.bio}
              </p>
            )}

            {(biz.location || biz.hours) && (
              <div className="mt-6 flex flex-wrap items-center gap-2.5">
                {biz.location && (
                  <button
                    type="button"
                    onClick={() => onNavigate?.('location-map')}
                    className="inline-flex items-center gap-2 rounded-full px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.08em] transition-opacity hover:opacity-80"
                    style={{ backgroundColor: chipBg, border: `1px solid ${chipBorder}`, color: chipText }}
                    aria-label="View location on map"
                  >
                    <span className="flex" style={{ color: accentText }}>
                      <MapPinIcon className="h-3.5 w-3.5" />
                    </span>
                    {biz.location}
                  </button>
                )}
                {biz.hours && (
                  <span
                    className="inline-flex items-center gap-2 rounded-full px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.08em]"
                    style={{ backgroundColor: chipBg, border: `1px solid ${chipBorder}`, color: chipText }}
                  >
                    <span className="flex" style={{ color: accentText }}>
                      <ClockIcon className="h-3.5 w-3.5" />
                    </span>
                    <time itemProp="openingHours">{biz.hours}</time>
                  </span>
                )}
              </div>
            )}

            <div className="mt-8 flex flex-wrap items-center gap-3">
              {primaryTarget && (
                <button
                  type="button"
                  onClick={() => onNavigate?.(primaryTarget)}
                  className="inline-flex items-center justify-center gap-2 rounded-full px-6 py-3.5 text-xs font-bold uppercase tracking-[0.14em] transition-all duration-300 hover:brightness-110 active:scale-[0.98] sm:px-7"
                  style={{ backgroundColor: accent, color: onAccent(accent) }}
                >
                  {primaryLabel}
                  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M13 7l5 5-5 5M6 12h12" />
                  </svg>
                </button>
              )}

              {waNumber && (
                <a
                  href={`https://wa.me/${waNumber}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center justify-center gap-2 rounded-full px-5 py-3.5 text-xs font-bold uppercase tracking-[0.14em] transition-opacity duration-300 hover:opacity-80 sm:px-6"
                  style={{
                    backgroundColor: isDark ? 'rgba(255,255,255,0.04)' : '#ffffff',
                    border: `1px solid ${accent}55`,
                    color: isDark ? '#ffffff' : '#0a0a0a',
                  }}
                  aria-label={`Contact ${biz.name} on WhatsApp`}
                >
                  <span className="flex" style={{ color: accentText }}>
                    <WhatsAppIcon className="h-4 w-4" />
                  </span>
                  WhatsApp
                </a>
              )}

              {biz.phone && (
                <a
                  href={`tel:${biz.phone}`}
                  itemProp="telephone"
                  className="inline-flex items-center justify-center gap-2 rounded-full px-5 py-3.5 text-xs font-bold uppercase tracking-[0.14em] transition-opacity duration-300 hover:opacity-80 sm:px-6"
                  style={{
                    border: `1px solid ${isDark ? 'rgba(255,255,255,0.16)' : 'rgba(0,0,0,0.12)'}`,
                    color: isDark ? '#e4e4e7' : '#3f3f46',
                  }}
                  aria-label={`Call ${biz.name} at ${biz.phone}`}
                >
                  <PhoneIcon className="h-4 w-4" />
                  Call
                </a>
              )}
            </div>

            {showTrust && (
              <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-zinc-500">
                <span className="inline-flex items-center gap-2">
                  <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: accent }} />
                  Secure checkout with Paystack
                </span>
                <span className="inline-flex items-center gap-2">
                  <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: accent }} />
                  Instant digital receipt
                </span>
              </div>
            )}

            {hasSocials && (
              <nav className="mt-6 flex items-center gap-2.5" aria-label="Social media links">
                {biz.socials.instagram && (
                  <a
                    href={biz.socials.instagram}
                    target="_blank"
                    rel="noreferrer"
                    className="flex h-10 w-10 items-center justify-center rounded-full transition-opacity hover:opacity-80"
                    style={{ backgroundColor: chipBg, border: `1px solid ${chipBorder}` }}
                    aria-label={`Follow ${biz.name} on Instagram`}
                  >
                    <span className="flex" style={{ color: accentText }}>
                      <InstagramIcon className="h-4 w-4" />
                    </span>
                  </a>
                )}
                {biz.socials.tiktok && (
                  <a
                    href={biz.socials.tiktok}
                    target="_blank"
                    rel="noreferrer"
                    className="flex h-10 w-10 items-center justify-center rounded-full transition-opacity hover:opacity-80"
                    style={{ backgroundColor: chipBg, border: `1px solid ${chipBorder}` }}
                    aria-label={`Follow ${biz.name} on TikTok`}
                  >
                    <span className="flex" style={{ color: accentText }}>
                      <TikTokIcon className="h-4 w-4" />
                    </span>
                  </a>
                )}
              </nav>
            )}
          </div>

          {/* Visual panel */}
          <div className="lg:col-span-5">
            {images.length > 0 ? (
              <div>
                <div
                  className="overflow-hidden rounded-3xl"
                  style={{ border: `1px solid ${accent}26`, boxShadow: `0 24px 60px -30px ${accent}66` }}
                >
                  <img
                    src={images[0]}
                    alt={`${biz.name} showcase`}
                    className="aspect-[4/3] w-full object-cover lg:aspect-[4/5]"
                    loading="eager"
                    fetchPriority="high"
                    decoding="async"
                  />
                </div>
                {images.length > 1 && (
                  <div className="mt-3 grid grid-cols-2 gap-3">
                    {images.slice(1, 3).map((src, index) => (
                      <div
                        key={index}
                        className="overflow-hidden rounded-2xl"
                        style={{ border: `1px solid ${accent}1f` }}
                      >
                        <img
                          src={src}
                          alt={`${biz.name} gallery preview ${index + 2}`}
                          className="aspect-[4/3] w-full object-cover"
                          loading="lazy"
                          decoding="async"
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div
                className="rounded-3xl p-8 text-center sm:p-10"
                style={{
                  backgroundColor: isDark ? 'rgba(255,255,255,0.03)' : '#ffffff',
                  border: `1px solid ${accent}26`,
                  boxShadow: `0 24px 60px -36px ${accent}59`,
                }}
              >
                <div
                  className="mx-auto flex h-24 w-24 items-center justify-center overflow-hidden rounded-3xl"
                  style={{ backgroundColor: accent + '14', border: `1px solid ${accent}30` }}
                >
                  {logo ? (
                    <img
                      src={logo}
                      alt={`${biz.name} logo`}
                      itemProp="logo"
                      className="h-full w-full object-cover"
                      loading="eager"
                      decoding="async"
                    />
                  ) : (
                    <span className="text-2xl font-semibold tracking-tight" style={{ color: accentText }}>
                      {initials}
                    </span>
                  )}
                </div>
                <p
                  className={`mt-5 text-xl font-semibold tracking-tight ${isDark ? 'text-white' : 'text-zinc-900'}`}
                >
                  {biz.name}
                </p>
                {biz.tagline && (
                  <p
                    className="mt-1 text-[11px] font-bold uppercase tracking-[0.18em]"
                    style={{ color: accentText }}
                  >
                    {biz.tagline}
                  </p>
                )}
                {(biz.location || biz.hours) && (
                  <p className={`mt-4 text-xs ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>
                    {[biz.location, biz.hours].filter(Boolean).join(' · ')}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
