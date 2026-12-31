// src/components/ads/AdContainer.jsx
// Unified ad container used on every business page (profile, property, booking):
//   1. Local campaigns from /api/ads/v1/serve (up to 5, rotated every 8s while in view)
//   2. AdSense fallback (GoogleAd) only when the pool is empty and not suppressed
//   3. Nothing at all when suppressed (ad-free add-on or admin kill switch)
//
// Event tracking:
//   - naive impression: fired when a creative becomes the active rotation item
//   - view (viewable):  fired when ≥50% of the creative is visible for ≥1s continuously
//   - click:            signed redirect URL from the serve response
import { useCallback, useEffect, useRef, useState } from 'react';
import { useAdSlot } from '../../hooks/useAdSlot';
import GoogleAd from './GoogleAd';
import { onAccent, readableAccent } from '../bio/siteUtils';

function tokenFromUrl(url) {
  try {
    return new URL(url, window.location.origin).searchParams.get('t') || '';
  } catch {
    return '';
  }
}

function fireBeacon(url, extra = {}) {
  if (!url) return;
  const token = tokenFromUrl(url);
  const body = JSON.stringify({ token, ...extra });
  try {
    if (navigator.sendBeacon) {
      // text/plain keeps this a CORS "simple request" (no preflight) while the
      // function still parses the JSON body from event.body.
      const blob = new Blob([body], { type: 'text/plain;charset=UTF-8' });
      if (navigator.sendBeacon(url, blob)) return;
    }
  } catch { /* fall through to fetch */ }
  try {
    fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
      body,
      keepalive: true,
      credentials: 'omit',
      mode: 'cors',
    }).catch(() => {});
  } catch { /* ignore */ }
}

// House promos use the site's own lime accent (same as the landing page CTA).
// Paid ads keep the business's accent colour passed in via props.
const HOUSE_LABEL_COLOR = '#4d7c0f'; // lime-700, readable on the white card
const HOUSE_BTN_BG = '#a3e635'; // lime-400
const HOUSE_BTN_TEXT = '#09090b'; // near-black

export function LocalAdCreative({ ad, accent = '#c8a97e', compact = false, innerRef }) {
  const isHouse = !!ad.is_house;
  const href = ad.click_url || '#';
  // The creative sits on a white card on every layout, so measure against white.
  const labelColor = isHouse ? HOUSE_LABEL_COLOR : readableAccent(accent, false, '#ffffff');
  const ctaColor = isHouse ? HOUSE_BTN_TEXT : onAccent(accent);
  return (
    <div
      ref={innerRef}
      className={`w-full bg-white text-zinc-900 rounded-2xl border-2 overflow-hidden ${compact ? 'flex items-center gap-3 p-2.5' : 'flex flex-col sm:flex-row items-stretch'}`}
      style={{ borderColor: accent + '40' }}
      data-ad-key={ad.key}
    >
      {ad.image_url && (
        compact ? (
          <img src={ad.image_url} alt="" className="w-12 h-12 rounded-lg object-cover shrink-0" loading="lazy" decoding="async" />
        ) : (
          <div className="sm:w-40 shrink-0 bg-zinc-50 flex items-center justify-center">
            <img src={ad.image_url} alt="" className="w-full h-28 sm:h-full max-h-40 object-cover" loading="lazy" decoding="async" />
          </div>
        )
      )}

      <div className={compact ? 'flex-1 min-w-0 flex items-center gap-3' : 'flex-1 p-4 sm:p-5 flex flex-col justify-center min-w-0'}>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-0.5">
            <span className="text-[9px] font-bold uppercase tracking-[0.15em]" style={{ color: labelColor }}>
              {ad.label || (isHouse ? 'From Five9' : 'Sponsored')}
            </span>
            {isHouse && (
              <span className="text-[9px] font-semibold text-zinc-400 uppercase tracking-wider">Free websites</span>
            )}
          </div>
          <h3 className={`font-bold text-zinc-900 leading-tight ${compact ? 'text-[13px] truncate' : 'text-sm sm:text-base mb-1'}`}>
            {ad.title}
          </h3>
          {ad.body && (
            <p className={`text-zinc-600 leading-relaxed ${compact ? 'text-[11px] truncate' : 'text-xs sm:text-sm line-clamp-2 mb-3'}`}>
              {ad.body}
            </p>
          )}
        </div>
        <a
          href={href}
          target="_blank"
          rel="sponsored nofollow noopener"
          className={`shrink-0 inline-flex items-center justify-center rounded-full font-bold uppercase tracking-[0.1em] transition-all duration-300 hover:brightness-110 active:scale-[0.98] ${
            compact ? 'px-3 py-1.5 text-[10px]' : 'self-start px-4 py-2 text-[11px]'
          }`}
          style={{
            backgroundColor: isHouse ? HOUSE_BTN_BG : accent,
            color: ctaColor,
          }}
        >
          {ad.cta_text || 'Learn More'}
        </a>
      </div>
    </div>
  );
}

/**
 * Banner container (one per business page).
 * Props:
 *   slug, page ('profile'|'property'|'booking'), accent, enabled
 *   slot (AdSense slot fallback), format, className, maxWidth, label
 */
export default function AdContainer({
  slug,
  page = 'profile',
  placement = 'banner',
  accent = '#c8a97e',
  enabled = true,
  slot,
  format = 'auto',
  className = '',
  maxWidth = '680px',
  label = 'Sponsored',
  compact = false,
  prefetched = null,
}) {
  // StickyAd can pass an already-fetched serve state (prefetched) so the
  // wrapper only renders once we know there is something to show and we
  // don't fetch the same container twice.
  const ownState = useAdSlot({ slug, page, placement, enabled: enabled && !prefetched });
  const { loading, suppressed, rotationMs, pool } = prefetched || ownState;

  const [index, setIndex] = useState(0);
  const [inView, setInView] = useState(false);
  const containerRef = useRef(null);
  const creativeRef = useRef(null);
  const viewedKeysRef = useRef(new Set());
  const viewTimerRef = useRef(null);
  const viewKeyRef = useRef(null);

  // Keep index valid if the pool changes.
  useEffect(() => {
    if (index >= pool.length) setIndex(0);
  }, [pool, index]);

  const activeAd = pool.length > 0 ? pool[Math.min(index, pool.length - 1)] : null;

  // Container in-view tracking (for rotation pause/resume).
  useEffect(() => {
    if (!activeAd) return;
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setInView(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) setInView(entry.isIntersecting);
      },
      { threshold: 0.25 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [!!activeAd]);

  // Rotation every 8s while the container is in view; cycles so there is no immediate repeat.
  useEffect(() => {
    if (!activeAd || pool.length < 2 || !inView) return;
    const ms = Math.max(2000, rotationMs || 8000);
    const timer = setInterval(() => {
      setIndex((prev) => (prev + 1) % pool.length);
    }, ms);
    return () => clearInterval(timer);
  }, [activeAd, pool.length, inView, rotationMs]);

  // Naive impression: fired when a creative becomes active.
  useEffect(() => {
    if (!activeAd || suppressed) return;
    fireBeacon(activeAd.impression_url);
  }, [activeAd?.key, suppressed]);

  const clearViewTimer = useCallback(() => {
    if (viewTimerRef.current) {
      clearTimeout(viewTimerRef.current);
      viewTimerRef.current = null;
    }
  }, []);

  // Viewable impression: ≥50% visible for ≥1 continuous second.
  useEffect(() => {
    clearViewTimer();
    if (!activeAd || suppressed) return;
    const key = activeAd.key;
    if (viewedKeysRef.current.has(key)) return;

    const el = creativeRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;

    let visible = false;
    viewKeyRef.current = key;

    const startTimer = () => {
      if (viewTimerRef.current || viewedKeysRef.current.has(key)) return;
      if (document.visibilityState === 'hidden') return;
      viewTimerRef.current = setTimeout(() => {
        viewTimerRef.current = null;
        if (!visible || viewKeyRef.current !== key) return;
        viewedKeysRef.current.add(key);
        fireBeacon(activeAd.view_url, { visible_ms: 1000 });
      }, 1000);
    };

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.target !== el) continue;
          const ratio = entry.isIntersecting ? entry.intersectionRatio : 0;
          if (ratio >= 0.5) {
            visible = true;
            startTimer();
          } else {
            visible = false;
            clearViewTimer();
          }
        }
      },
      { threshold: [0, 0.25, 0.5, 0.75, 1] }
    );
    observer.observe(el);

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') clearViewTimer();
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      clearViewTimer();
    };
  }, [activeAd?.key, suppressed, clearViewTimer]);

  useEffect(() => () => clearViewTimer(), [clearViewTimer]);

  if (!enabled) return null;
  if (suppressed) return null;
  // Hide the reserved space until the serve call resolves to avoid layout jumps.
  if (loading && !activeAd) return null;

  // AdSense fallback: only when the local pool is empty (and not suppressed).
  if (!activeAd) {
    if (!slot) return null;
    return (
      <div className={`w-full ${className}`} aria-label="Sponsored content">
        <div
          className="rounded-2xl p-5 sm:p-6 lg:p-8 flex flex-col items-center mx-auto"
          style={{ backgroundColor: accent + '08', borderColor: accent + '15', borderWidth: '1px', maxWidth }}
        >
          <span className="mb-4 inline-flex items-center rounded-full bg-zinc-100 px-2.5 py-1 text-[9px] font-semibold uppercase tracking-[0.2em] text-zinc-600">
            {label}
          </span>
          <GoogleAd slot={slot} className="w-full" format={format} />
        </div>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className={`w-full ${className}`}
      aria-label="Sponsored content"
      data-ad-container={placement}
    >
      <div className="mx-auto" style={compact ? undefined : { maxWidth }}>
        {!compact && pool.length > 1 && (
          <div className="mb-2 flex justify-end px-1">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[0.16em] text-zinc-600">
              Sponsored
              <span className="tabular-nums text-zinc-500" aria-live="off">
                {Math.min(index, pool.length - 1) + 1} / {pool.length}
              </span>
            </span>
          </div>
        )}
        <LocalAdCreative key={activeAd.key} ad={activeAd} accent={accent} compact={compact} innerRef={creativeRef} />
      </div>
    </div>
  );
}
