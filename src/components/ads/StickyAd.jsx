// src/components/ads/StickyAd.jsx
// Unified sticky-mobile ad container (local pool + AdSense fallback).
//
// Behaviour:
//   • Mobile only (never renders at lg+).
//   • Appears after scrolling ≥20% AND 5s on page; hides near the footer (≥85%).
//   • Dismissal remembered for 7 days (localStorage).
//   • Max 3 opens per visitor per day.
//   • Never renders an empty bar: the serve call decides if there is a local
//     campaign (or an AdSense fallback slot) before the wrapper mounts. When
//     the business is ad-free or the admin kill switch is off the serve API
//     returns suppressed and nothing renders at all.
import { useEffect, useRef, useState } from 'react';
import AdContainer from './AdContainer';
import { useAdSlot } from '../../hooks/useAdSlot';

const DISMISS_KEY = 'five9_ad_sticky_dismissed_until';
const OPENS_KEY = 'five9_ad_sticky_opens';
const DISMISS_DAYS = 7;
const MAX_OPENS_PER_DAY = 3;
const DWELL_MS = 5000;

function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function readDismissed() {
  try {
    return Number(localStorage.getItem(DISMISS_KEY) || 0) > Date.now();
  } catch {
    return false;
  }
}

function readOpens() {
  try {
    const raw = JSON.parse(localStorage.getItem(OPENS_KEY) || '{}');
    return raw && raw.day === todayKey() ? Number(raw.count) || 0 : 0;
  } catch {
    return 0;
  }
}

function writeOpens(count) {
  try {
    localStorage.setItem(OPENS_KEY, JSON.stringify({ day: todayKey(), count }));
  } catch { /* ignore */ }
}

export default function StickyAd({
  slug,
  page = 'profile',
  accent = '#c8a97e',
  enabled = true,
  slot,
  bottomOffsetClass = '',
}) {
  const [isMobile, setIsMobile] = useState(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(max-width: 1023px)').matches;
  });
  const [dwellOk, setDwellOk] = useState(false);
  const [scrollPct, setScrollPct] = useState(0);
  const [dismissed, setDismissed] = useState(() => readDismissed());
  const [capReached, setCapReached] = useState(() => readOpens() >= MAX_OPENS_PER_DAY);
  const openCountedRef = useRef(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(max-width: 1023px)');
    const onChange = (e) => setIsMobile(e.matches);
    if (mq.addEventListener) mq.addEventListener('change', onChange);
    else mq.addListener(onChange);
    return () => {
      if (mq.removeEventListener) mq.removeEventListener('change', onChange);
      else mq.removeListener(onChange);
    };
  }, []);

  // Dwell timer: 5s after mount.
  useEffect(() => {
    if (!enabled || !isMobile) return;
    const t = setTimeout(() => setDwellOk(true), DWELL_MS);
    return () => clearTimeout(t);
  }, [enabled, isMobile]);

  // Scroll position tracker.
  useEffect(() => {
    if (!enabled || !isMobile) return;
    let raf = 0;
    const measure = () => {
      raf = 0;
      const doc = document.documentElement;
      const max = doc.scrollHeight - window.innerHeight;
      setScrollPct(max > 0 ? window.scrollY / max : 0);
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(measure);
    };
    measure();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [enabled, isMobile]);

  const eligible =
    enabled && isMobile && dwellOk && !dismissed && !capReached && scrollPct > 0.2 && scrollPct < 0.85;

  // Fetch the serve state only once the sticky is eligible. Suppression is
  // decided server-side (ad-free add-on / admin kill switch).
  const adState = useAdSlot({ slug, page, placement: 'sticky', enabled: eligible });
  const hasContent =
    adState.pool.length > 0 || (!adState.loading && !adState.suppressed && !!slot);
  const visible = eligible && hasContent;

  // Count each actual open (ad displayed) against the daily cap. The cap only
  // blocks FUTURE opens, so the 3rd open still gets shown; once it closes, no
  // more opens are allowed until the local day rolls over.
  useEffect(() => {
    if (visible) {
      if (openCountedRef.current) return;
      openCountedRef.current = true;
      const count = readOpens();
      if (count < MAX_OPENS_PER_DAY) writeOpens(count + 1);
      return;
    }
    openCountedRef.current = false;
    if (readOpens() >= MAX_OPENS_PER_DAY) setCapReached(true);
  }, [visible]);

  const handleDismiss = () => {
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now() + DISMISS_DAYS * 24 * 60 * 60 * 1000));
    } catch { /* ignore */ }
    setDismissed(true);
  };

  if (!visible) return null;

  return (
    <div
      className={`fixed left-0 right-0 z-40 lg:hidden ${bottomOffsetClass || 'bottom-0'}`}
      style={{ animation: 'slideUp 0.35s ease-out' }}
      role="complementary"
      aria-label="Sponsored content"
    >
      <div className="bg-black/95 backdrop-blur-md border-t border-white/10 p-2">
        <div className="relative max-w-3xl mx-auto px-1">
          <button
            type="button"
            onClick={handleDismiss}
            className="absolute -top-3 right-0 w-7 h-7 bg-zinc-800 border border-zinc-700 rounded-full flex items-center justify-center text-zinc-400 hover:text-white transition-colors z-10"
            aria-label="Close sponsored content"
          >
            <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>

          <AdContainer
            slug={slug}
            page={page}
            placement="sticky"
            accent={accent}
            enabled={visible}
            slot={slot}
            format="horizontal"
            compact
            prefetched={adState}
          />
        </div>
      </div>

      <style>{`
        @keyframes slideUp {
          from { transform: translateY(100%); opacity: 0; }
          to   { transform: translateY(0);    opacity: 1; }
        }
      `}</style>
    </div>
  );
}
