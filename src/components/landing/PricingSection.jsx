// src/components/landing/PricingSection.jsx
// Free website for every business. Monetisation comes from ads, plus the
// optional ₦1,000 / 30-day ad-free add-on. No monthly subscription.
import { Link } from 'react-router-dom';

export default function PricingSection({ T }) {
  const freeFeatures = [
    'A free professional website',
    'Unlimited visits & a shareable link',
    'Take bookings and payments online',
    'Sell products, services, food & more',
    'Google Maps pin & directions',
    'Free Five9 house promos for your business',
  ];

  const adFreeFeatures = [
    'Hides every ad container on your pages',
    'Covers partner ads and Google ads',
    'Optional add-on for every business',
    '₦1,000 for 30 days',
    'Auto-restores when it expires',
    'No auto-renewal, no lock-in',
  ];

  return (
    <section className="py-20 md:py-28 border-t border-white/5">
      <div className="max-w-6xl mx-auto px-4 sm:px-6">
        <div className="text-center mb-16" data-animate>
          <h2 className="font-display text-4xl sm:text-5xl font-bold text-white">
            A free website. Ads keep it free.
          </h2>
          <p className="mt-4 text-zinc-400 text-base max-w-xl mx-auto">
            Every business gets a complete Five9 website for ₦0, with no monthly fee and no card required.
            Ads keep the lights on. Prefer a cleaner page? Add the optional ad-free pass for ₦1,000 / 30 days.
          </p>
        </div>

        <div className="grid md:grid-cols-2 gap-8 max-w-4xl mx-auto">
          {/* FREE WEBSITE */}
          <div className="bg-zinc-900/50 border border-zinc-800 p-8 rounded-2xl flex flex-col" data-animate data-delay-1>
            <p className="text-xs font-bold uppercase tracking-wider text-zinc-400">Every business</p>
            <div className="mt-4 flex items-baseline gap-2">
              <span className="font-display text-5xl font-bold text-white">₦0</span>
              <span className="text-zinc-500 text-sm">/forever</span>
            </div>
            <ul className="mt-8 space-y-3 text-sm text-zinc-300 flex-1">
              {freeFeatures.map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <svg className="w-4 h-4 text-lime-400 shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="3">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                  </svg>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
            <Link
              to="/signup"
              className="mt-8 block w-full bg-lime-400 text-black py-4 font-bold hover:bg-lime-300 transition-all text-center rounded-lg"
            >
              Create your free website
            </Link>
          </div>

          {/* AD-FREE ADD-ON */}
          <div className="bg-lime-400/5 border-2 border-lime-400/20 p-8 rounded-2xl flex flex-col" data-animate data-delay-2>
            <div className="flex justify-between items-center">
              <p className="text-xs font-bold uppercase tracking-wider text-lime-400">Optional add-on</p>
              <span className="text-[10px] font-bold text-black bg-lime-400 px-2 py-0.5 rounded-full">AD-FREE</span>
            </div>
            <div className="mt-4 flex items-baseline gap-2">
              <span className="font-display text-5xl font-bold text-white">₦1,000</span>
              <span className="text-zinc-500 text-sm">/30 days</span>
            </div>
            <ul className="mt-8 space-y-3 text-sm text-zinc-300 flex-1">
              {adFreeFeatures.map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <svg className="w-4 h-4 text-lime-400 shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="3">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                  </svg>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
            <Link
              to="/signup"
              className="mt-8 block w-full bg-white text-black py-4 font-bold hover:bg-zinc-200 transition-all text-center rounded-lg"
            >
              Start free, go ad-free anytime
            </Link>
          </div>
        </div>

        <div className="max-w-xl mx-auto text-center mt-12 text-zinc-500 text-xs space-y-2" data-animate data-delay-3>
          <p>Your website is always free. The ad-free pass is an optional extra; your page still works without it.</p>
          <p>Want to advertise your own business on Five9? Ad packages start at 7 days.</p>
        </div>
      </div>
    </section>
  );
}
