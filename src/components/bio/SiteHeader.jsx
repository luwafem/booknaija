// src/components/bio/SiteHeader.jsx
// Sticky top navigation for the default business site layout: brand on the
// left, section anchors in the middle, contact actions on the right, and a
// collapsible menu on small screens.
import { useState } from 'react';
import { PhoneIcon, WhatsAppIcon } from '../Icons';
import { getInitials, onAccent, readableAccent } from './siteUtils';

export default function SiteHeader({
  biz,
  accent = '#c8a97e',
  isDark = false,
  navItems = [],
  waNumber = '',
  onNavigate,
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const accentText = readableAccent(accent, isDark);

  const logo = biz.logo || biz.avatar;
  const initials = getInitials(biz.name) || 'F9';
  const mobile = navItems.length > 0;

  const handleNav = (id) => {
    setMenuOpen(false);
    onNavigate?.(id);
  };

  const goTop = () => {
    setMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <header
      className={`sticky top-0 z-50 border-b backdrop-blur-md ${isDark ? 'bg-zinc-950/90' : 'bg-white/90'}`}
      style={{ borderColor: accent + '1a' }}
    >
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-5 sm:h-[72px] sm:px-8 lg:px-12">
        {/* Brand */}
        <button
          type="button"
          onClick={goTop}
          className="flex min-w-0 items-center gap-3 text-left"
          aria-label={`${biz.name} home`}
        >
          <span
            className="flex h-9 w-9 flex-shrink-0 items-center justify-center overflow-hidden rounded-xl text-xs font-bold sm:h-10 sm:w-10"
            style={{ backgroundColor: accent + '14', border: `1px solid ${accent}30`, color: accentText }}
          >
            {logo ? (
              <img
                src={logo}
                alt=""
                className="h-full w-full object-cover"
                loading="eager"
                decoding="async"
              />
            ) : (
              initials
            )}
          </span>
          <span className="min-w-0">
            <span
              className={`block truncate text-sm font-semibold tracking-tight sm:text-base ${isDark ? 'text-white' : 'text-zinc-900'}`}
            >
              {biz.name}
            </span>
            {biz.tagline && (
              <span
                className={`hidden truncate text-[10px] font-semibold uppercase tracking-[0.16em] sm:block ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}
              >
                {biz.tagline}
              </span>
            )}
          </span>
        </button>

        {/* Desktop navigation */}
        {mobile && (
          <nav className="hidden items-center gap-1 lg:flex" aria-label="Page sections">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`rounded-full px-3.5 py-2 text-[11px] font-bold uppercase tracking-[0.12em] transition-opacity hover:opacity-70 ${isDark ? 'text-zinc-300' : 'text-zinc-600'}`}
              >
                {item.label}
              </button>
            ))}
          </nav>
        )}

        {/* Contact actions + mobile menu toggle */}
        <div className="flex items-center gap-2">
          {waNumber && (
            <a
              href={`https://wa.me/${waNumber}`}
              target="_blank"
              rel="noreferrer"
              className="hidden items-center justify-center gap-2 rounded-full px-4 py-2.5 text-[11px] font-bold uppercase tracking-[0.12em] transition-all duration-300 hover:brightness-110 sm:inline-flex"
              style={{ backgroundColor: accent, color: onAccent(accent) }}
              aria-label={`Contact ${biz.name} on WhatsApp`}
            >
              <WhatsAppIcon className="h-4 w-4" />
              WhatsApp
            </a>
          )}
          {biz.phone && (
            <a
              href={`tel:${biz.phone}`}
              className="hidden items-center justify-center gap-2 rounded-full px-4 py-2.5 text-[11px] font-bold uppercase tracking-[0.12em] transition-opacity hover:opacity-70 md:inline-flex"
              style={{ border: `1px solid ${accentText}40`, color: accentText }}
              aria-label={`Call ${biz.name} at ${biz.phone}`}
            >
              <PhoneIcon className="h-4 w-4" />
              Call
            </a>
          )}
          {mobile && (
            <button
              type="button"
              onClick={() => setMenuOpen((open) => !open)}
              className={`inline-flex h-10 w-10 items-center justify-center rounded-full border transition-opacity hover:opacity-70 lg:hidden ${isDark ? 'text-white' : 'text-zinc-900'}`}
              style={{ borderColor: accent + '30' }}
              aria-expanded={menuOpen}
              aria-controls="mobile-site-menu"
              aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            >
              {menuOpen ? (
                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              ) : (
                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M4 7h16M4 12h16M4 17h16" />
                </svg>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Mobile menu */}
      {mobile && menuOpen && (
        <div
          id="mobile-site-menu"
          className={`border-t px-5 pb-5 pt-2 sm:px-8 lg:hidden ${isDark ? 'bg-zinc-950' : 'bg-white'}`}
          style={{ borderColor: accent + '1a' }}
        >
          <nav className="flex flex-col" aria-label="Mobile page sections">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className="border-b py-3 text-left text-xs font-bold uppercase tracking-[0.14em] transition-opacity hover:opacity-70"
                style={{ borderColor: accent + '10', color: isDark ? '#e4e4e7' : '#27272a' }}
              >
                {item.label}
              </button>
            ))}
          </nav>
          {(waNumber || biz.phone) && (
            <div className="flex flex-wrap gap-2.5 pt-4">
              {waNumber && (
                <a
                  href={`https://wa.me/${waNumber}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-full px-4 py-3 text-[11px] font-bold uppercase tracking-[0.12em]"
                  style={{ backgroundColor: accent, color: onAccent(accent) }}
                >
                  <WhatsAppIcon className="h-4 w-4" />
                  WhatsApp
                </a>
              )}
              {biz.phone && (
                <a
                  href={`tel:${biz.phone}`}
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-full px-4 py-3 text-[11px] font-bold uppercase tracking-[0.12em]"
                  style={{ border: `1px solid ${accentText}40`, color: accentText }}
                >
                  <PhoneIcon className="h-4 w-4" />
                  Call
                </a>
              )}
            </div>
          )}
        </div>
      )}
    </header>
  );
}
