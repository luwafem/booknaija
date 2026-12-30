// src/hooks/useAdSlot.js
// Fetches the eligible ad pool for one container (banner or sticky) from the
// versioned serve API. Suppression (admin kill switch or active ad-free add-on)
// is decided server-side at serve time.
import { useEffect, useState } from 'react';

const EMPTY = {
  loading: false,
  suppressed: true,
  rotationMs: 8000,
  pool: [],
  failed: false,
};

export function useAdSlot({ slug, page = 'profile', placement = 'banner', enabled = true }) {
  const [state, setState] = useState(() => ({ loading: !!enabled && !!slug, suppressed: false, rotationMs: 8000, pool: [], failed: false }));

  useEffect(() => {
    if (!enabled || !slug) {
      setState({ ...EMPTY, loading: false, suppressed: true });
      return;
    }

    const controller = new AbortController();
    let cancelled = false;
    setState((prev) => ({ ...prev, loading: true }));

    const url = `/api/ads/v1/serve?slug=${encodeURIComponent(slug)}&page=${encodeURIComponent(page)}&placement=${encodeURIComponent(placement)}`;
    fetch(url, { signal: controller.signal, credentials: 'omit', headers: { Accept: 'application/json' } })
      .then((res) => {
        if (!res.ok) throw new Error(`serve failed (${res.status})`);
        return res.json();
      })
      .then((data) => {
        if (cancelled) return;
        setState({
          loading: false,
          suppressed: !!data.suppressed,
          rotationMs: Number(data.rotation_ms) || 8000,
          pool: Array.isArray(data.pool) ? data.pool : [],
          failed: false,
        });
      })
      .catch((err) => {
        if (cancelled || (err && err.name === 'AbortError')) return;
        // Render nothing when the ad service is unavailable. AdSense must only
        // appear after a successful serve response with suppressed=false and an
        // empty pool - otherwise an ad-free add-on or the admin kill switch
        // could be bypassed during an outage.
        setState({ loading: false, suppressed: true, rotationMs: 8000, pool: [], failed: true });
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [slug, page, placement, enabled]);

  return state;
}
