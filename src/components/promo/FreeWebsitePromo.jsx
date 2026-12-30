// src/components/promo/FreeWebsitePromo.jsx
// Platform-wide "everybody gets a free website" promo blocks.
// Variants: banner (large CTA band) | inline (compact card) | strip (slim one-liner)
// Palette follows the host page: dark = landing lime on zinc, light = blog purple on white.
import { Link } from 'react-router-dom';

const COPY = {
  eyebrow: 'Free websites for every business',
  headline: 'Your business deserves a free website.',
  sub: 'Five9 gives every Nigerian business a free, professional website: take bookings, sell products and get discovered. No code, no monthly fee. Ads keep it free.',
  cta: 'Create your free page',
};

export default function FreeWebsitePromo({
  variant = 'banner',
  className = '',
  dark = true,
  headline,
  sub,
  cta,
}) {
  const title = headline || COPY.headline;
  const body = sub || COPY.sub;
  const ctaLabel = cta || COPY.cta;

  if (variant === 'strip') {
    return (
      <div
        className={`w-full border-y ${
          dark ? 'border-white/10 bg-white/[0.03] text-zinc-400' : 'border-zinc-200 bg-white text-zinc-600'
        } ${className}`}
      >
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 flex flex-col sm:flex-row items-center justify-center gap-x-3 gap-y-1 text-center sm:text-left">
          <span className={`text-[10px] font-bold uppercase tracking-[0.18em] ${dark ? 'text-white' : 'text-purple-600'}`}>
            Free websites
          </span>
          <span className="text-xs sm:text-sm">
            Every business gets a free Five9 website. <span className="text-zinc-500">Ads keep it free.</span>
          </span>
          <Link
            to="/signup"
            className={`text-xs sm:text-sm font-bold underline underline-offset-4 transition-colors ${
              dark
                ? 'text-white decoration-white/40 hover:text-zinc-300'
                : 'text-purple-600 decoration-purple-600 hover:text-purple-700'
            }`}
          >
            {ctaLabel} →
          </Link>
        </div>
      </div>
    );
  }

  if (variant === 'inline') {
    return (
      <div
        className={`rounded-2xl border p-5 sm:p-6 ${
          dark ? 'border-lime-400/20 bg-lime-400/[0.04]' : 'border-purple-100 bg-purple-50'
        } ${className}`}
      >
        <p className={`text-[10px] font-bold uppercase tracking-[0.2em] mb-2 ${dark ? 'text-lime-400' : 'text-purple-600'}`}>
          {COPY.eyebrow}
        </p>
        <h3 className={`text-lg sm:text-xl font-bold leading-snug ${dark ? 'text-white' : 'text-zinc-900'}`}>{title}</h3>
        <p className={`mt-2 text-sm leading-relaxed ${dark ? 'text-zinc-400' : 'text-zinc-600'}`}>{body}</p>
        <Link
          to="/signup"
          className={`mt-4 inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-xs font-bold uppercase tracking-[0.1em] transition-colors ${
            dark ? 'bg-lime-400 text-black hover:bg-lime-300' : 'bg-purple-600 text-white hover:bg-purple-700'
          }`}
        >
          {ctaLabel} →
        </Link>
      </div>
    );
  }

  // banner
  return (
    <section className={`px-4 sm:px-6 ${className}`}>
      <div
        className={`max-w-6xl mx-auto rounded-3xl border px-6 py-10 sm:px-12 sm:py-14 ${
          dark ? 'border-lime-400/20 bg-zinc-900 text-white' : 'border-purple-100 bg-purple-50 text-zinc-900'
        }`}
      >
        <div className="max-w-2xl">
          <p className={`text-[10px] font-bold uppercase tracking-[0.22em] mb-3 ${dark ? 'text-lime-400' : 'text-purple-600'}`}>
            {COPY.eyebrow}
          </p>
          <h2 className="font-display text-3xl sm:text-4xl md:text-5xl font-bold leading-[1.1] tracking-tight">{title}</h2>
          <p className={`mt-4 text-sm sm:text-base leading-relaxed max-w-xl ${dark ? 'text-zinc-400' : 'text-zinc-600'}`}>
            {body}
          </p>
          <div className="mt-7 flex flex-col sm:flex-row gap-3 sm:items-center">
            <Link
              to="/signup"
              className={`inline-flex items-center justify-center gap-2 rounded-full px-7 py-3.5 text-sm font-bold transition-colors ${
                dark ? 'bg-lime-400 text-black hover:bg-lime-300' : 'bg-purple-600 text-white hover:bg-purple-700'
              }`}
            >
              {ctaLabel} →
            </Link>
            <span className="text-xs text-zinc-500 sm:ml-2">
              Free forever · No card needed · Live in minutes
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
