import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { XIcon } from '../../../Icons';
import { useDialog } from '../../../ui/dialogA11y';
import { EGREEN, buildWhatsAppLink } from './EstateoLayout';

const NAV_LINKS = [
  { label: 'Home', href: '#top' },
  { label: 'About', href: '#about' },
  { label: 'Properties', href: '#properties' },
  { label: 'Agents', href: '#agents' },
  { label: 'Contact', href: '#contact' },
];

export default function EstateoHeader({ biz, accent }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const panelRef = useRef(null);
  const closeMobile = () => setMobileOpen(false);

  useDialog({ open: mobileOpen, onClose: closeMobile, panelRef });

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 20);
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

  const waLink = buildWhatsAppLink(biz.whatsapp, `Hi ${biz.name}, I'd like to enquire.`);

  return (
    <>
      <header
        id="top"
        className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 ${
          scrolled ? 'bg-white/95 backdrop-blur-md shadow-sm border-b border-gray-100' : 'bg-white'
        }`}
      >
        <div className="max-w-7xl mx-auto px-5 sm:px-8 lg:px-12">
          <div className="flex items-center justify-between h-16 lg:h-20">
            {/* Logo */}
            <Link to={`/${biz.slug}`} className="flex items-center gap-2.5 shrink-0">
              {biz.logo ? (
                <img
                  src={biz.logo}
                  alt={biz.name}
                  className="w-9 h-9 rounded-lg object-cover"
                />
              ) : (
                <div
                  className="w-9 h-9 rounded-lg flex items-center justify-center font-bold text-white text-sm"
                  style={{ backgroundColor: EGREEN }}
                >
                  {biz.name?.charAt(0) || 'E'}
                </div>
              )}
              <span className="font-bold text-[17px] tracking-tight text-gray-900 hidden sm:block">
                {biz.name}
              </span>
            </Link>

            {/* Desktop nav */}
            <nav className="hidden lg:flex items-center gap-1">
              {NAV_LINKS.map((link) => (
                <a
                  key={link.label}
                  href={link.href}
                  className="px-4 py-2 text-sm font-medium text-gray-600 hover:text-gray-900 rounded-full transition-colors"
                >
                  {link.label}
                </a>
              ))}
            </nav>

            {/* Right actions */}
            <div className="flex items-center gap-3">
              <a
                href={waLink || '#contact'}
                target={waLink ? '_blank' : undefined}
                rel={waLink ? 'noreferrer' : undefined}
                className="hidden lg:inline-flex h-10 items-center rounded-full px-5 text-sm font-semibold text-white transition-opacity hover:opacity-90"
                style={{ backgroundColor: EGREEN }}
              >
                Contact us
              </a>

              {/* Mobile menu button */}
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="lg:hidden w-10 h-10 flex items-center justify-center text-gray-700 hover:bg-gray-100 rounded-full transition-colors"
                aria-label="Open menu"
                aria-haspopup="dialog"
                aria-expanded={mobileOpen}
              >
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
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
            className="absolute inset-0 animate-modal-fade bg-zinc-950/50 backdrop-blur-sm"
            aria-hidden="true"
            onClick={closeMobile}
          />
          <div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-label={`${biz.name || 'Business'} menu`}
            tabIndex={-1}
            className="dialog-surface absolute right-0 top-0 flex h-full w-full max-w-xs animate-sheet-right flex-col border-l border-gray-200 bg-white text-gray-900 shadow-2xl outline-none"
            style={{ '--focus-ring': accent || EGREEN }}
          >
            <div className="flex items-center justify-between gap-3 border-b border-gray-100 px-5 py-5">
              <div className="flex min-w-0 items-center gap-2.5">
                {biz.logo ? (
                  <img src={biz.logo} alt="" className="h-8 w-8 shrink-0 rounded-lg object-cover" />
                ) : (
                  <div
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xs font-bold text-white"
                    style={{ backgroundColor: EGREEN }}
                  >
                    {biz.name?.charAt(0) || 'E'}
                  </div>
                )}
                <span className="truncate text-sm font-bold tracking-tight">{biz.name}</span>
              </div>
              <button
                type="button"
                onClick={closeMobile}
                aria-label="Close menu"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-gray-200 bg-white text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-900"
              >
                <XIcon className="h-4 w-4" />
              </button>
            </div>

            <nav className="flex-1 overflow-y-auto px-3 py-4" aria-label="Page sections">
              {NAV_LINKS.map((link) => (
                <a
                  key={link.label}
                  href={link.href}
                  onClick={closeMobile}
                  className="block rounded-xl px-4 py-3 text-base font-medium text-gray-700 transition-colors hover:bg-gray-50 hover:text-gray-900"
                >
                  {link.label}
                </a>
              ))}
            </nav>

            <div className="border-t border-gray-100 p-5">
              <a
                href={waLink || '#contact'}
                target={waLink ? '_blank' : undefined}
                rel={waLink ? 'noreferrer' : undefined}
                onClick={closeMobile}
                className="flex h-11 w-full items-center justify-center rounded-full text-sm font-semibold text-white transition-opacity hover:opacity-90"
                style={{ backgroundColor: EGREEN }}
              >
                Chat on WhatsApp
              </a>
              {biz.location && (
                <p className="mt-3 text-center text-xs text-gray-500">{biz.location}</p>
              )}
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Offset for fixed header */}
      <div className="h-16 lg:h-20" />
    </>
  );
}
