// src/components/ui/Lightbox.jsx
// Shared full-screen image viewer used by product, vehicle, gallery and
// property lightboxes. Supports keyboard arrows, Escape, swipe and thumbnails.
import { useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useDialog } from './dialogA11y';

export default function Lightbox(props) {
  if (!props.open || typeof document === 'undefined') return null;
  return createPortal(<LightboxPanel {...props} />, document.body);
}

function LightboxPanel({
  onClose,
  images = [],
  index = 0,
  onIndexChange,
  alt = 'Image',
  title,
  eyebrow,
  accent = '#c8a97e',
  getSrc,
}) {
  const panelRef = useRef(null);
  const touchStartX = useRef(null);
  const generatedId = useId().replace(/:/g, '');
  const titleId = title ? `lightbox-title-${generatedId}` : undefined;

  const list = (Array.isArray(images) ? images : []).filter(Boolean);
  const count = list.length;
  const safeIndex = count ? Math.min(Math.max(Number(index) || 0, 0), count - 1) : 0;

  const goTo = (next) => {
    if (count < 1 || typeof onIndexChange !== 'function') return;
    onIndexChange(((next % count) + count) % count);
  };

  useDialog({
    onClose,
    panelRef,
    onKeyDown: (event) => {
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        goTo(safeIndex + 1);
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        goTo(safeIndex - 1);
      }
    },
  });

  const resolveSrc = (image, width) => {
    if (!image) return '';
    return typeof getSrc === 'function' ? getSrc(image, width) : image;
  };

  const handleTouchStart = (event) => {
    touchStartX.current = event.targetTouches?.[0]?.clientX ?? null;
  };

  const handleTouchEnd = (event) => {
    if (touchStartX.current === null || count <= 1) return;
    const endX = event.changedTouches?.[0]?.clientX ?? touchStartX.current;
    const delta = touchStartX.current - endX;
    touchStartX.current = null;
    if (Math.abs(delta) < 50) return;
    goTo(delta > 0 ? safeIndex + 1 : safeIndex - 1);
  };

  return (
    <div
      ref={panelRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-label={!titleId ? alt || 'Image viewer' : undefined}
      tabIndex={-1}
      className="dialog-surface fixed inset-0 z-[120] flex animate-modal-fade flex-col bg-zinc-950 text-zinc-100 outline-none"
      style={{ '--focus-ring': '#ffffff' }}
    >
      <div className="flex h-16 shrink-0 items-center justify-between gap-4 border-b border-white/10 px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <span
            className="h-2 w-2 shrink-0 rounded-full"
            style={{ backgroundColor: accent }}
            aria-hidden="true"
          />
          <div className="min-w-0">
            {eyebrow && (
              <p className="truncate text-[10px] font-semibold uppercase tracking-[0.18em] text-zinc-500">
                {eyebrow}
              </p>
            )}
            {title && (
              <p id={titleId} className="truncate text-sm font-medium tracking-tight text-zinc-100">
                {title}
              </p>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-3">
          {count > 0 && (
            <span className="text-xs font-medium tabular-nums text-zinc-400" aria-live="polite">
              {safeIndex + 1}
              <span className="mx-1 text-zinc-600">/</span>
              {count}
            </span>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close image viewer"
            data-dialog-close
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-white/[0.04] text-zinc-300 transition-colors hover:bg-white/10 hover:text-white"
          >
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      </div>

      <div
        className="relative flex min-h-0 flex-1 items-center justify-center px-3 py-4 sm:px-16 sm:py-6"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        {count > 1 && (
          <button
            type="button"
            onClick={() => goTo(safeIndex - 1)}
            aria-label="Previous image"
            className="absolute left-3 top-1/2 z-10 hidden h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/10 bg-white/[0.06] text-zinc-200 transition-colors hover:bg-white/[0.12] hover:text-white sm:flex md:left-6"
          >
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75">
              <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5L8.25 12l7.5-7.5" />
            </svg>
          </button>
        )}

        {count > 0 ? (
          <img
            src={resolveSrc(list[safeIndex], 1600)}
            alt={alt}
            className="max-h-full max-w-full select-none rounded-lg object-contain"
            decoding="async"
            draggable="false"
          />
        ) : (
          <p className="text-sm text-zinc-400">No images to show.</p>
        )}

        {count > 1 && (
          <button
            type="button"
            onClick={() => goTo(safeIndex + 1)}
            aria-label="Next image"
            className="absolute right-3 top-1/2 z-10 hidden h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/10 bg-white/[0.06] text-zinc-200 transition-colors hover:bg-white/[0.12] hover:text-white sm:flex md:right-6"
          >
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75">
              <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
            </svg>
          </button>
        )}
      </div>

      {count > 1 && (
        <div className="shrink-0 border-t border-white/10 px-4 py-3 sm:px-6 sm:py-4">
          <div className="no-scrollbar mx-auto flex max-w-full items-center justify-center gap-2 overflow-x-auto">
            {list.map((img, idx) => {
              const selected = idx === safeIndex;
              return (
                <button
                  key={`${img}-${idx}`}
                  type="button"
                  onClick={() => goTo(idx)}
                  aria-label={`View image ${idx + 1}`}
                  aria-current={selected ? 'true' : undefined}
                  className={`relative h-14 w-14 shrink-0 overflow-hidden rounded-xl border-2 transition-all sm:h-16 sm:w-16 ${
                    selected ? 'opacity-100' : 'border-transparent opacity-45 hover:opacity-75'
                  }`}
                  style={selected ? { borderColor: accent } : undefined}
                >
                  <img
                    src={resolveSrc(img, 200)}
                    alt=""
                    className="h-full w-full object-cover"
                    loading="lazy"
                    decoding="async"
                    draggable="false"
                  />
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
