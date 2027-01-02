// PropertyHeader.jsx
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { XIcon } from '../../Icons';
import { useDialog } from '../../ui/dialogA11y';
import { onAccent } from '../siteUtils';

const NAV_ITEMS = ['Listings', 'About', 'Contact'];

export default function PropertyHeader({ biz, accent, isDark }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const panelRef = useRef(null);
  const closeMobile = () => setMobileOpen(false);

  useDialog({ open: mobileOpen, onClose: closeMobile, panelRef });

  const whatsappLink = biz.whatsapp
    ? `https://wa.me/234${biz.whatsapp.replace(/^0/, '')}`
    : '#';

  useEffect(() => {
    if (!mobileOpen) return undefined;
    const onResize = () => {
      if (window.innerWidth >= 768) setMobileOpen(false);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [mobileOpen]);

  const ctaStyle = 'inline-flex items-center gap-2.5 px-6 py-2.5 text-[11px] font-bold tracking-[0.15em] uppercase rounded-full transition-all duration-300 hover:brightness-110 hover:shadow-sm';
  const ctaColors = { backgroundColor: accent, color: onAccent(accent) };

  const drawerTheme = isDark
    ? {
        panel: 'border-white/10 bg-zinc-950 text-white',
        muted: 'text-zinc-500',
        hover: 'hover:bg-white/[0.06]',
        divider: 'border-white/10',
        close: 'border-white/10 bg-white/[0.04] text-zinc-400 hover:bg-white/10 hover:text-white',
        focusRing: accent || '#e4e4e7',
      }
    : {
        panel: 'border-zinc-200 bg-white text-zinc-900',
        muted: 'text-zinc-500',
        hover: 'hover:bg-zinc-100',
        divider: 'border-zinc-200',
        close: 'border-zinc-200 bg-white text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900',
        focusRing: accent || '#18181b',
      };

  return (
    <>
      <header className="fixed top-0 left-0 right-0 z-50 transition-all duration-500 bg-transparent backdrop-blur-xl border-b-0">
        <div className="max-w-7xl mx-auto px-6 sm:px-10 lg:px-14">
          <div className="flex items-center justify-between h-20">
            <a href="#" className="flex items-center gap-3.5 group">
              {biz.logo ? (
                <img
                  src={biz.logo}
                  alt={biz.name}
                  className="w-9 h-9 rounded-full object-cover ring-1 ring-white/20 transition-transform duration-300 group-hover:scale-105"
                />
              ) : (
                <div
                  className="w-9 h-9 rounded-full flex items-center justify-center font-semibold text-xs backdrop-blur-sm"
                  style={{ backgroundColor: accent || '#333333', color: onAccent(accent || '#333333') }}
                >
                  {biz.name?.charAt(0)}
                </div>
              )}
              <span className="font-semibold text-[15px] tracking-wide hidden sm:block text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.8)] transition-colors duration-300">
                {biz.name}
              </span>
            </a>

            <nav className="hidden md:flex items-center gap-2">
              {NAV_ITEMS.map((item) => (
                <a
                  key={item}
                  href={`#${item.toLowerCase()}`}
                  className="px-4 py-2 text-[11px] font-semibold tracking-[0.2em] uppercase text-white/80 hover:text-white hover:bg-white/10 rounded-full transition-all duration-300"
                >
                  {item}
                </a>
              ))}
            </nav>

            <div className="flex items-center gap-4">
              <a
                href={whatsappLink}
                target="_blank"
                rel="noreferrer"
                className={"hidden sm:inline-flex " + ctaStyle}
                style={ctaColors}
              >
                <svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
                </svg>
                Inquire
              </a>

              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="md:hidden w-10 h-10 flex items-center justify-center text-white hover:bg-white/10 rounded-full transition-colors duration-300"
                aria-label="Open menu"
                aria-haspopup="dialog"
                aria-expanded={mobileOpen}
              >
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6.75h16.5M3.75 12h16.5M3.75 17.25h16.5" />
                </svg>
              </button>
            </div>
          </div>
        </div>
      </header>

      {mobileOpen && createPortal(
        <div className="fixed inset-0 z-[80] md:hidden">
          <div
            className="absolute inset-0 animate-modal-fade bg-zinc-950/60 backdrop-blur-sm"
            aria-hidden="true"
            onClick={closeMobile}
          />
          <div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-label={`${biz.name || 'Business'} menu`}
            tabIndex={-1}
            className={`dialog-surface absolute right-0 top-0 flex h-full w-full max-w-sm animate-sheet-right flex-col border-l shadow-2xl outline-none ${drawerTheme.panel}`}
            style={{ '--focus-ring': drawerTheme.focusRing }}
          >
            <div className={`flex items-center justify-between gap-3 border-b px-6 py-5 ${drawerTheme.divider}`}>
              <div className="flex min-w-0 items-center gap-3">
                {biz.logo ? (
                  <img src={biz.logo} alt="" className="h-9 w-9 shrink-0 rounded-full object-cover" />
                ) : (
                  <div
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold"
                    style={{ backgroundColor: accent || '#333333', color: onAccent(accent || '#333333') }}
                  >
                    {biz.name?.charAt(0)}
                  </div>
                )}
                <span className="truncate text-sm font-semibold tracking-tight">{biz.name}</span>
              </div>
              <button
                type="button"
                onClick={closeMobile}
                aria-label="Close menu"
                className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border transition-colors ${drawerTheme.close}`}
              >
                <XIcon className="h-4 w-4" />
              </button>
            </div>

            <nav className="flex-1 overflow-y-auto px-5 py-6" aria-label="Page sections">
              {NAV_ITEMS.map((item, i) => (
                <a
                  key={item}
                  href={`#${item.toLowerCase()}`}
                  onClick={closeMobile}
                  className={`flex items-baseline justify-between rounded-2xl px-4 py-4 text-2xl font-medium tracking-tight transition-colors ${drawerTheme.hover}`}
                >
                  {item}
                  <span className={`text-[10px] font-semibold tracking-[0.2em] ${drawerTheme.muted}`}>
                    {String(i + 1).padStart(2, '0')}
                  </span>
                </a>
              ))}
            </nav>

            <div className={`border-t px-6 py-5 ${drawerTheme.divider}`}>
              <a
                href={whatsappLink}
                target="_blank"
                rel="noreferrer"
                onClick={closeMobile}
                className={"flex w-full items-center justify-center gap-3 " + ctaStyle}
                style={ctaColors}
              >
                <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
                </svg>
                Inquire via WhatsApp
              </a>
              {biz.location && (
                <p className={`mt-3 text-center text-[11px] ${drawerTheme.muted}`}>{biz.location}</p>
              )}
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}
