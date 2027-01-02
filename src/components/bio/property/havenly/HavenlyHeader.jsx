// src/components/bio/property/havenly/HavenlyHeader.jsx
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { XIcon } from '../../../Icons';
import { useDialog } from '../../../ui/dialogA11y';
import { onAccent } from '../../siteUtils';
import {
  HAVENLY_BG,
  HAVENLY_DARK,
  HAVENLY_BORDER,
  HAVENLY_MUTED,
  buildWhatsAppLink,
} from './HavenlyLayout';

const NAV_LINKS = [
  { label: 'Home', href: '#top' },
  { label: 'Properties', href: '#havenly-properties' },
  { label: 'About', href: '#havenly-about' },
  { label: 'Contact', href: '#havenly-contact' },
];

export default function HavenlyHeader({ biz, accent }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const panelRef = useRef(null);
  const closeMobile = () => setMobileOpen(false);

  useDialog({ open: mobileOpen, onClose: closeMobile, panelRef });

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!mobileOpen) return undefined;
    const onResize = () => {
      if (window.innerWidth >= 1024) setMobileOpen(false);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [mobileOpen]);

  const waLink = buildWhatsAppLink(biz.whatsapp, `Hi ${biz.name}, I'd like to enquire about a property.`);

  return (
    <>
      <header
        id="top"
        className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 ${
          scrolled ? 'bg-white/95 backdrop-blur-md shadow-sm' : 'bg-white'
        }`}
        style={{ borderBottom: scrolled ? `1px solid ${HAVENLY_BORDER}` : 'none' }}
      >
        <div className="max-w-7xl mx-auto px-5 sm:px-8 lg:px-12">
          <div className="flex items-center justify-between h-16 lg:h-[68px]">
            {/* Logo */}
            <Link to={`/${biz.slug}`} className="flex items-center gap-2.5 shrink-0">
              <span className="flex h-8 w-8 shrink-0 flex-col items-center justify-center gap-[3px]">
                <span className="block h-[2px] w-5 rounded-full" style={{ backgroundColor: accent }} />
                <span className="block h-[2px] w-3.5 rounded-full" style={{ backgroundColor: HAVENLY_DARK }} />
              </span>
              <span className="font-bold text-[15px] tracking-tight text-[#1a1a1a] hidden sm:block">
                {biz.name}
              </span>
            </Link>

            {/* Desktop nav */}
            <nav className="hidden lg:flex items-center gap-1">
              {NAV_LINKS.map((link) => (
                <a
                  key={link.label}
                  href={link.href}
                  className="px-4 py-2 text-[13px] font-medium text-[#6b6b6b] hover:text-[#1a1a1a] rounded-full transition-colors"
                >
                  {link.label}
                </a>
              ))}
            </nav>

            {/* Right actions */}
            <div className="flex items-center gap-2">
              <a
                href={waLink || '#havenly-contact'}
                target={waLink ? '_blank' : undefined}
                rel={waLink ? 'noreferrer' : undefined}
                className="hidden sm:inline-flex h-9 items-center rounded-full px-4 text-[12px] font-semibold transition-opacity hover:opacity-90"
                style={{ backgroundColor: accent, color: onAccent(accent) }}
              >
                Enquire
              </a>
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="lg:hidden inline-flex h-10 w-10 items-center justify-center rounded-full text-[#1a1a1a] transition-colors hover:bg-[#f4f2ec]"
                aria-label="Open menu"
                aria-haspopup="dialog"
                aria-expanded={mobileOpen}
              >
                <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.7}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5" />
                </svg>
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Mobile drawer */}
      {mobileOpen && createPortal(
        <div className="fixed inset-0 z-[80] lg:hidden">
          <div
            className="absolute inset-0 animate-modal-fade bg-zinc-950/45 backdrop-blur-sm"
            aria-hidden="true"
            onClick={closeMobile}
          />
          <div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-label={`${biz.name || 'Business'} menu`}
            tabIndex={-1}
            className="dialog-surface absolute right-0 top-0 flex h-full w-full max-w-xs animate-sheet-right flex-col border-l shadow-2xl outline-none"
            style={{ backgroundColor: HAVENLY_BG, borderColor: HAVENLY_BORDER, '--focus-ring': accent || HAVENLY_DARK }}
          >
            <div className="flex items-center justify-between gap-3 px-5 py-5" style={{ borderBottom: `1px solid ${HAVENLY_BORDER}` }}>
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-[0.2em]" style={{ color: HAVENLY_MUTED }}>
                  Menu
                </p>
                <p className="truncate text-base font-bold tracking-tight" style={{ color: HAVENLY_DARK }}>
                  {biz.name}
                </p>
              </div>
              <button
                type="button"
                onClick={closeMobile}
                aria-label="Close menu"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border bg-white transition-colors hover:bg-[#f4f2ec]"
                style={{ borderColor: HAVENLY_BORDER, color: HAVENLY_MUTED }}
              >
                <XIcon className="h-4 w-4" />
              </button>
            </div>

            <nav className="flex-1 overflow-y-auto px-4 py-5" aria-label="Page sections">
              {NAV_LINKS.map((link, i) => (
                <a
                  key={link.label}
                  href={link.href}
                  onClick={closeMobile}
                  className="flex items-baseline justify-between rounded-2xl px-3 py-4 text-2xl font-medium tracking-tight transition-colors hover:bg-white"
                  style={{ color: HAVENLY_DARK }}
                >
                  {link.label}
                  <span className="text-[10px] font-semibold tracking-[0.2em]" style={{ color: HAVENLY_MUTED }}>
                    {String(i + 1).padStart(2, '0')}
                  </span>
                </a>
              ))}
            </nav>

            <div className="p-5" style={{ borderTop: `1px solid ${HAVENLY_BORDER}` }}>
              <a
                href={waLink || '#havenly-contact'}
                target={waLink ? '_blank' : undefined}
                rel={waLink ? 'noreferrer' : undefined}
                onClick={closeMobile}
                className="flex h-11 w-full items-center justify-center rounded-full text-sm font-semibold transition-opacity hover:opacity-90"
                style={{ backgroundColor: accent, color: onAccent(accent) }}
              >
                Enquire on WhatsApp
              </a>
              {biz.location && (
                <p className="mt-3 text-center text-[11px]" style={{ color: HAVENLY_MUTED }}>
                  {biz.location}
                </p>
              )}
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Offset for fixed header */}
      <div className="h-16 lg:h-[68px]" />
    </>
  );
}
