// src/components/ui/DetailModal.jsx
// Two-pane storefront quick view shared by products, menu items, vehicles and
// property cards. Media stays on the left (stacked on mobile) with a scrollable
// editorial detail column and a sticky action footer.
import { useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { readableAccent } from '../bio/siteUtils';
import { CloseButton } from './Modal';
import { useDialog } from './dialogA11y';
import { modalThemes } from './modalTheme';

export default function DetailModal(props) {
  if (!props.open || typeof document === 'undefined') return null;
  return createPortal(<DetailModalPanel {...props} />, document.body);
}

function DetailModalPanel({
  onClose,
  theme = 'light',
  accent = '#c8a97e',
  images = [],
  imageIndex = 0,
  onImageIndexChange,
  onOpenLightbox,
  imageAlt = '',
  badge = null,
  eyebrow,
  title,
  children,
  footer,
  mediaClassName = '',
  closeOnBackdrop = true,
}) {
  const panelRef = useRef(null);
  const generatedId = useId().replace(/:/g, '');
  const titleId = title ? `detail-title-${generatedId}` : undefined;
  useDialog({ onClose, panelRef });

  const isDark = theme === 'dark';
  const tokens = modalThemes[theme] || modalThemes.light;
  const accentText = readableAccent(accent, isDark);
  const gallery = (Array.isArray(images) ? images : []).filter(Boolean);
  const count = gallery.length;
  const current = count ? Math.min(Math.max(Number(imageIndex) || 0, 0), count - 1) : 0;
  const canBrowse = count > 1 && typeof onImageIndexChange === 'function';
  const canZoom = count > 0 && typeof onOpenLightbox === 'function';

  const stepImage = (direction) => {
    if (!canBrowse) return;
    onImageIndexChange((current + direction + count) % count);
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-stretch justify-center sm:items-center sm:p-6">
      <div
        className="absolute inset-0 animate-modal-fade bg-zinc-950/75 backdrop-blur-sm"
        aria-hidden="true"
        onClick={() => {
          if (closeOnBackdrop && onClose) onClose();
        }}
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-label={!titleId ? imageAlt || 'Item details' : undefined}
        tabIndex={-1}
        className={`dialog-surface relative flex h-[100dvh] w-full animate-sheet-up flex-col overflow-hidden border-0 outline-none sm:h-[min(88dvh,780px)] sm:max-w-5xl sm:animate-modal-pop sm:flex-row sm:rounded-3xl sm:border ${tokens.panel}`}
        style={{ '--focus-ring': accentText }}
      >
        <div
          className={`relative flex h-[40dvh] min-h-[230px] shrink-0 flex-col sm:h-full sm:min-h-0 sm:w-[52%] ${mediaClassName}`}
        >
          <div className={`relative min-h-0 flex-1 overflow-hidden ${isDark ? 'bg-zinc-950' : 'bg-zinc-100'}`}>
            <button
              type="button"
              onClick={onOpenLightbox}
              disabled={!canZoom}
              aria-label={canZoom ? 'Open full-screen image' : undefined}
              className={`group relative flex h-full w-full items-center justify-center ${
                canZoom ? 'cursor-zoom-in' : 'cursor-default'
              }`}
            >
              {count > 0 ? (
                <img
                  src={gallery[current]}
                  alt={imageAlt}
                  className="h-full w-full object-contain p-3 sm:p-6"
                  loading="lazy"
                  decoding="async"
                  draggable="false"
                />
              ) : (
                <span className={`flex flex-col items-center gap-2 ${isDark ? 'text-zinc-600' : 'text-zinc-400'}`}>
                  <svg className="h-10 w-10" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.5">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909M3.75 21h16.5A2.25 2.25 0 0022.5 18.75V5.25A2.25 2.25 0 0020.25 3H3.75A2.25 2.25 0 001.5 5.25v13.5A2.25 2.25 0 003.75 21z" />
                  </svg>
                  <span className="text-[11px] font-medium uppercase tracking-[0.16em]">No photo</span>
                </span>
              )}
              {canZoom && (
                <span className="pointer-events-none absolute bottom-4 right-4 hidden h-9 w-9 items-center justify-center rounded-full border border-zinc-200/70 bg-white/90 text-zinc-700 opacity-0 shadow-sm transition-opacity group-hover:opacity-100 sm:flex">
                  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0zM10 7v3m0 0v3m0-3h3m-3 0H7" />
                  </svg>
                </span>
              )}
            </button>

            {badge && <div className="pointer-events-none absolute left-4 top-4 z-20">{badge}</div>}

            {canBrowse && (
              <>
                <button
                  type="button"
                  onClick={() => stepImage(-1)}
                  aria-label="Previous image"
                  className="absolute left-3 top-1/2 z-20 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-zinc-200/70 bg-white/90 text-zinc-800 shadow-sm backdrop-blur-sm transition-colors hover:bg-white sm:h-10 sm:w-10"
                >
                  <svg className="h-4 w-4 sm:h-5 sm:w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5L8.25 12l7.5-7.5" />
                  </svg>
                </button>
                <button
                  type="button"
                  onClick={() => stepImage(1)}
                  aria-label="Next image"
                  className="absolute right-3 top-1/2 z-20 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-zinc-200/70 bg-white/90 text-zinc-800 shadow-sm backdrop-blur-sm transition-colors hover:bg-white sm:h-10 sm:w-10"
                >
                  <svg className="h-4 w-4 sm:h-5 sm:w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
                  </svg>
                </button>
              </>
            )}
          </div>

          {count > 1 && (
            <div
              className={`no-scrollbar flex shrink-0 items-center gap-2 overflow-x-auto border-t px-4 py-3 ${
                isDark ? 'border-white/10 bg-zinc-950/50' : 'border-zinc-200/80 bg-white/90'
              }`}
            >
              {gallery.map((img, idx) => {
                const selected = idx === current;
                return (
                  <button
                    key={`${img}-${idx}`}
                    type="button"
                    onClick={() => {
                      if (typeof onImageIndexChange === 'function') onImageIndexChange(idx);
                    }}
                    aria-label={`Show image ${idx + 1}`}
                    aria-current={selected ? 'true' : undefined}
                    className={`relative h-12 w-12 shrink-0 overflow-hidden rounded-xl transition-all sm:h-14 sm:w-14 ${
                      selected ? 'opacity-100' : 'opacity-50 hover:opacity-80'
                    }`}
                    style={{
                      boxShadow: selected
                        ? `0 0 0 2px ${accent}`
                        : `0 0 0 1px ${isDark ? 'rgba(255,255,255,0.12)' : 'rgba(24,24,27,0.10)'}`,
                    }}
                  >
                    <img src={img} alt="" className="h-full w-full object-cover" loading="lazy" decoding="async" />
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className={`flex min-h-0 min-w-0 flex-1 flex-col ${isDark ? 'bg-zinc-900' : 'bg-white'}`}>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-6 sm:px-8 sm:py-8">
            {(eyebrow || title) && (
              <header className="mb-5 pr-12 sm:mb-6">
                {eyebrow && (
                  <p className={`text-[10px] font-semibold uppercase tracking-[0.18em] ${tokens.eyebrow}`}>
                    {eyebrow}
                  </p>
                )}
                {title && (
                  <h2
                    id={titleId}
                    className={`text-2xl font-semibold leading-tight tracking-tight sm:text-[28px] ${tokens.title} ${
                      eyebrow ? 'mt-1.5' : ''
                    }`}
                  >
                    {title}
                  </h2>
                )}
              </header>
            )}
            {children}
          </div>

          {footer && (
            <div className={`shrink-0 border-t px-5 py-4 sm:px-8 sm:py-5 ${tokens.footerBorder}`}>
              {footer}
            </div>
          )}
        </div>

        <CloseButton
          onClick={onClose}
          theme="light"
          label="Close details"
          className="absolute right-4 top-4 z-30 shadow-md"
        />
      </div>
    </div>
  );
}
