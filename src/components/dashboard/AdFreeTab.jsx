// src/components/dashboard/AdFreeTab.jsx
// Optional ad-free add-on: ₦1,000 for 30 days. Paid by every business
// (business owners cannot toggle this themselves - only Paystack payment or
// an admin grant changes the state). Hides every ad container on the
// business's pages, including partner ads and Google AdSense. The Five9
// attribution strip stays visible. Auto-restores when the window expires.
import { useCallback, useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { getCsrfToken } from '../../lib/csrf';

const PRICE_NGN = '1,000';
const DURATION_DAYS = 30;

function formatDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-NG', { day: 'numeric', month: 'long', year: 'numeric' });
}

export default function AdFreeTab({ biz, accent = '#c8a97e', card = '', refreshBusiness }) {
  const queryClient = useQueryClient();
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [verifyLoading, setVerifyLoading] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const verifiedRef = useRef('');

  const adFreeUntil = biz?.adFreeUntil || null;
  // Read the clock once per mount instead of calling Date.now() during render.
  const [mountedAt] = useState(() => Date.now());
  const isActive = !!adFreeUntil && new Date(adFreeUntil).getTime() > mountedAt;
  const adsKilled = biz?.adsEnabled === false;

  // ── Verify on Paystack return (?adfree_ref=SUCCESS&reference=XXX) ──
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('adfree_ref') !== 'SUCCESS') return;
    const reference = params.get('reference') || params.get('trxref');
    if (!reference) return;
    const guardKey = `${biz?.slug || ''}:${reference}`;
    if (verifiedRef.current === guardKey) return;
    verifiedRef.current = guardKey;

    setVerifyLoading(true);
    setError('');
    setMessage('');

    fetch('/api/ad-free-verify', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRF-Token': getCsrfToken(),
      },
      credentials: 'same-origin',
      body: JSON.stringify({ reference, slug: biz?.slug }),
    })
      .then((r) => r.json().then((data) => ({ ok: r.ok, data })))
      .then(async ({ ok, data }) => {
        if (ok && data.success) {
          setMessage(`Payment confirmed. Your pages are ad-free until ${formatDate(data.ad_free_until)}.`);
          queryClient.invalidateQueries({ queryKey: ['business', biz?.slug] });
          if (refreshBusiness) await refreshBusiness();
        } else {
          setError(data.error || 'We could not verify the payment. If you were charged, contact support.');
        }
      })
      .catch(() => setError('Network error while verifying the payment. Please refresh to check your status.'))
      .finally(() => {
        setVerifyLoading(false);
        // Strip the Paystack params so a manual refresh doesn't re-verify.
        const clean = new URLSearchParams(window.location.search);
        clean.delete('adfree_ref');
        clean.delete('reference');
        clean.delete('trxref');
        const qs = clean.toString();
        window.history.replaceState({}, '', window.location.pathname + (qs ? `?${qs}` : ''));
      });
  }, [biz?.slug, queryClient, refreshBusiness]);

  const handleCheckout = useCallback(async () => {
    setCheckoutLoading(true);
    setError('');
    setMessage('');
    try {
      const res = await fetch('/api/ad-free-checkout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': getCsrfToken(),
        },
        credentials: 'same-origin',
        body: JSON.stringify({ slug: biz.slug }),
      });
      const data = await res.json();
      if (!res.ok || !data.authorization_url) {
        setError(data.error || 'Unable to start checkout. Please try again.');
        setCheckoutLoading(false);
        return;
      }
      // Redirect to Paystack's hosted checkout.
      window.location.href = data.authorization_url;
    } catch {
      setError('Network error starting checkout. Please try again.');
      setCheckoutLoading(false);
    }
  }, [biz?.slug]);

  const busy = checkoutLoading || verifyLoading;

  return (
    <div className="space-y-6">
      {/* ── STATUS CARD ── */}
      <div className={card}>
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 mb-5">
          <div>
            <h3 className="text-sm font-bold text-white tracking-tight">Ad-free status</h3>
            <p className="text-xs text-zinc-400 mt-1 leading-relaxed max-w-lg">
              Your website is free forever. Ads keep Five9 free for every business. The optional ad-free
              pass removes every ad container from your pages for {DURATION_DAYS} days.
            </p>
          </div>
          <span
            className={`self-start px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider whitespace-nowrap ${
              isActive
                ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                : 'bg-white/[0.04] text-zinc-400 border border-white/[0.08]'
            }`}
          >
            {isActive ? 'Ad-free active' : 'Ads showing'}
          </span>
        </div>

        {verifyLoading && (
          <div className="mb-4 rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 py-3 text-xs text-zinc-300 flex items-center gap-2">
            <span className="w-3.5 h-3.5 border-2 border-zinc-600 border-t-white rounded-full animate-spin" />
            Confirming your payment with Paystack…
          </div>
        )}
        {message && (
          <div className="mb-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-300">
            {message}
          </div>
        )}
        {error && (
          <div className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-300">
            {error}
          </div>
        )}

        {isActive ? (
          <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/[0.04] p-5">
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-emerald-400 mb-1.5">
              Ad-free until
            </p>
            <p className="text-2xl font-bold text-white tracking-tight">{formatDate(adFreeUntil)}</p>
            <p className="text-xs text-zinc-400 mt-2 leading-relaxed">
              Every ad container on your profile, property and booking pages is hidden, including partner ads
              and Google AdSense. When this date passes, ads automatically resume. Want longer? Adding another{' '}
              {DURATION_DAYS} days extends from your current end date.
            </p>
          </div>
        ) : (
          <div className="rounded-2xl border border-white/[0.08] bg-white/[0.02] p-5">
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] mb-1.5" style={{ color: accent }}>
              Ads are currently showing
            </p>
            <p className="text-xs text-zinc-400 leading-relaxed">
              {adFreeUntil
                ? `Your last ad-free window ended on ${formatDate(adFreeUntil)}. Ads have automatically resumed. You can start a new window any time.`
                : 'Your pages show partner ads and/or Google ads in one banner slot and one mobile sticky slot. Add the ad-free pass to hide them.'}
            </p>
          </div>
        )}
      </div>

      {/* ── OFFER CARD ── */}
      <div className={card}>
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-6">
          <div className="flex-1">
            <div className="flex items-baseline gap-2 mb-2">
              <span className="text-3xl font-bold text-white tracking-tight">₦{PRICE_NGN}</span>
              <span className="text-xs text-zinc-500">/ {DURATION_DAYS} days</span>
            </div>
            <ul className="space-y-2 text-xs text-zinc-300 mt-4">
              {[
                'Hides every ad container on your business pages',
                'Covers partner ads and Google AdSense',
                'One-time payment: no auto-renewal, no card stored',
                'Auto-restores ads when the window expires',
                'Available to every business, paid or free',
              ].map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <svg className="w-3.5 h-3.5 mt-0.5 shrink-0" style={{ color: accent }} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                  </svg>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="md:w-64 shrink-0">
            <button
              type="button"
              onClick={handleCheckout}
              disabled={busy || !biz?.email}
              className="w-full rounded-full px-6 py-3.5 text-xs font-bold uppercase tracking-[0.12em] text-black transition-all duration-300 hover:brightness-110 active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed"
              style={{ backgroundColor: accent }}
            >
              {checkoutLoading
                ? 'Opening checkout…'
                : isActive
                ? `Extend ${DURATION_DAYS} days for ₦${PRICE_NGN}`
                : `Get ad-free for ₦${PRICE_NGN}`}
            </button>
            <p className="text-[11px] text-zinc-500 mt-3 leading-relaxed text-center md:text-left">
              {!biz?.email
                ? 'Add an email address under Info first. Paystack sends the receipt there.'
                : 'Secure payment via Paystack. Your business email is used for the receipt.'}
            </p>
            {adsKilled && (
              <p className="text-[11px] text-amber-400/90 mt-3 leading-relaxed">
                Note: ads are currently disabled on your page by Five9 support, so your page is already ad-free.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* ── WHAT STAYS ── */}
      <div className={card}>
        <h3 className="text-sm font-bold text-white tracking-tight mb-3">What stays visible</h3>
        <p className="text-xs text-zinc-400 leading-relaxed">
          The small “Website by Five9 · Create your own free website” attribution strip at the bottom of your
          pages always remains. It is part of every Five9 website and is not an ad container. Your own
          promotions, reviews and content are, of course, never hidden.
        </p>
      </div>
    </div>
  );
}
