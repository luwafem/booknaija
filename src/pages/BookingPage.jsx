import { useParams, useSearchParams } from 'react-router-dom';
import { useState, useEffect, useRef } from 'react';
import { useBusinessWithSEO } from '../hooks/useBusinessWithSEO';
import SEO from '../hooks/useSEO';
import BookingForm from '../components/BookingForm';
import { WhatsAppIcon } from '../components/Icons';
import AdContainer from '../components/ads/AdContainer';
import StickyAd from '../components/ads/StickyAd';
import Five9Attribution from '../components/ads/Five9Attribution';
import { AD_SLOT_TOP, AD_SLOT_STICKY_MOBILE } from '../components/ads/adSlots';
import { formatWhatsAppNumber, getInitials, onAccent, readableAccent } from '../components/bio/siteUtils';

export default function BookingPage() {
  const { slug } = useParams();
  const [params] = useSearchParams();
  const reference = params.get('reference') || params.get('trxref');

  const { business: biz, loading } = useBusinessWithSEO(slug);

  const [selectedId, setSelectedId] = useState('');
  const [selectedProducts, setSelectedProducts] = useState([]);
  const [selectedProductVariants, setSelectedProductVariants] = useState({});
  const [selectedFood, setSelectedFood] = useState([]);
  const [selectedFoodVariants, setSelectedFoodVariants] = useState({});
  const [selectedCar, setSelectedCar] = useState(null);

  // Prevent syncing empty state back to sessionStorage before cart is loaded
  const [isCartLoaded, setIsCartLoaded] = useState(false);

  // Ref to track the previous cart string to avoid unnecessary writes
  const prevCartRef = useRef('');

  // Load the saved cart from session storage on mount
  useEffect(() => {
    if (!biz || !biz.active) return;

    // If returning from Paystack payment, clear cart and skip loading
    if (reference) {
      sessionStorage.removeItem(`cart_${slug}`);
      setIsCartLoaded(true);
      return;
    }

    try {
      const cart = JSON.parse(sessionStorage.getItem(`cart_${slug}`) || '{}');

      if (cart.service) {
        const exists = biz.services?.some(s => s.id === cart.service);
        if (exists) setSelectedId(cart.service);
      }

      if (cart.products && cart.products.length > 0) {
        const validProducts = cart.products.filter(id => biz.products?.some(p => p.id === id));
        setSelectedProducts(validProducts);

        const validVariants = {};
        for (const id of validProducts) {
          const p = biz.products.find(pr => pr.id === id);
          if (cart.productVariants && cart.productVariants[id]) {
            validVariants[id] = cart.productVariants[id];
          } else {
            const variant = {};
            if (p?.sizes?.length) variant.size = p.sizes[0];
            if (p?.colors?.length) variant.color = p.colors[0];
            if (Object.keys(variant).length) validVariants[id] = variant;
          }
        }
        setSelectedProductVariants(validVariants);
      }

      if (cart.food && cart.food.length > 0) {
        const validFood = cart.food.filter(id => biz.food?.some(f => f.id === id));
        setSelectedFood(validFood);

        const validVariants = {};
        for (const id of validFood) {
          const f = biz.food.find(fd => fd.id === id);
          if (cart.foodVariants && cart.foodVariants[id]) {
            validVariants[id] = cart.foodVariants[id];
          } else {
            validVariants[id] = { quantity: 1, addons: {}, finalPrice: f?.price || 0 };
          }
        }
        setSelectedFoodVariants(validVariants);
      }

      if (cart.car) {
        const car = biz.cars?.find(c => c.id === cart.car);
        if (car) setSelectedCar(car);
      }
    } catch (e) {
      console.error("Failed to load cart", e);
    }

    setIsCartLoaded(true);
  }, [biz, slug, reference]);

  // Sync React state back to session storage when the user modifies the cart
  useEffect(() => {
    if (!isCartLoaded || !biz || reference) return;

    const cart = {
      service: selectedId,
      products: selectedProducts,
      productVariants: selectedProductVariants,
      food: selectedFood,
      foodVariants: selectedFoodVariants,
      car: selectedCar?.id || null
    };

    const cartString = JSON.stringify(cart);

    // Only write to sessionStorage if the cart has actually changed
    if (cartString !== prevCartRef.current) {
      sessionStorage.setItem(`cart_${slug}`, cartString);
      prevCartRef.current = cartString;
    }

  }, [isCartLoaded, selectedId, selectedProducts, selectedProductVariants, selectedFood, selectedFoodVariants, selectedCar, slug, biz, reference]);

  const theme = biz?.theme || 'light';
  const isDark = theme === 'dark';
  const accent = biz?.accent || '#c8a97e';
  const accentText = readableAccent(accent, isDark);
  const accentFillText = onAccent(accent);
  const mutedText = isDark ? 'text-zinc-400' : 'text-zinc-600';
  const line = isDark ? 'rgba(255,255,255,0.09)' : 'rgba(24,24,27,0.09)';
  const focusVars = { '--booking-focus': accentText };

  if (loading) {
    return (
      <div className={`booking-surface min-h-screen flex items-center justify-center ${isDark ? 'bg-zinc-950' : 'bg-[#fafafa]'}`} style={focusVars}>
        <div className="text-center">
          <div
            className="w-8 h-8 border-2 rounded-full animate-spin mx-auto mb-4"
            style={{ borderColor: accent + '33', borderTopColor: accent }}
          />
          <p className={`text-sm ${mutedText}`}>Loading...</p>
        </div>
      </div>
    );
  }

  if (!biz || !biz.active) {
    return (
      <div className={`booking-surface min-h-screen flex items-center justify-center px-6 ${isDark ? 'bg-zinc-950' : 'bg-[#fafafa]'}`} style={focusVars}>
        <div className="text-center max-w-sm">
          <img src="/five9-logo.svg" alt="Five9" className="mx-auto mb-6 h-9 w-auto" />
          <p className={`text-sm ${isDark ? 'text-zinc-300' : 'text-zinc-600'}`}>
            This business page is not available.
          </p>
          <a
            href="/"
            className="mt-5 inline-flex items-center justify-center rounded-full px-6 py-3 text-[11px] font-bold uppercase tracking-[0.14em] transition-all duration-300 hover:brightness-110 active:scale-[0.98]"
            style={{ backgroundColor: accent, color: accentFillText }}
          >
            Go to Five9
          </a>
        </div>
      </div>
    );
  }

  const logo = biz.logo || biz.avatar;
  const initials = getInitials(biz.name) || 'F9';
  const waNumber = formatWhatsAppNumber(biz.whatsapp || biz.phone);
  const adsEnabled = biz.adsEnabled !== false;

  return (
    <div className={`booking-surface min-h-screen pb-40 lg:pb-0 ${isDark ? 'bg-zinc-950 text-zinc-100' : 'bg-[#fafafa] text-zinc-900'}`} style={focusVars}>
      <SEO title={`Book ${biz.name}`} description={`Complete your booking with ${biz.name}`} noIndex={true} />

      <a
        href="#booking-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[60] focus:rounded-full focus:px-4 focus:py-2 focus:text-sm focus:font-semibold"
        style={{ backgroundColor: accent, color: accentFillText }}
      >
        Skip to booking form
      </a>

      <header
        className={`sticky top-0 z-50 border-b backdrop-blur-md ${isDark ? 'bg-zinc-950/90' : 'bg-white/90'}`}
        style={{ borderColor: accent + '1a' }}
      >
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-4 px-5 sm:h-[72px] sm:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <a
              href={`/${slug}`}
              className={`flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full border transition-colors ${
                isDark
                  ? 'text-zinc-300 hover:bg-white/5 hover:text-white'
                  : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900'
              }`}
              style={{ borderColor: line }}
              aria-label={`Back to ${biz.name}`}
            >
              <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
              </svg>
            </a>

            <a href={`/${slug}`} className="flex min-w-0 items-center gap-3">
              {logo ? (
                <img
                  src={logo}
                  alt=""
                  className="h-10 w-10 flex-shrink-0 rounded-xl object-cover"
                />
              ) : (
                <span
                  className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl text-xs font-bold"
                  style={{ backgroundColor: accent + '14', border: `1px solid ${accent}30`, color: accentText }}
                >
                  {initials}
                </span>
              )}
              <span className="min-w-0">
                <span
                  className={`block truncate text-sm font-semibold tracking-tight sm:text-base ${
                    isDark ? 'text-white' : 'text-zinc-900'
                  }`}
                >
                  {biz.name}
                </span>
                <span
                  className={`block truncate text-[10px] font-semibold uppercase tracking-[0.16em] ${
                    isDark ? 'text-zinc-400' : 'text-zinc-600'
                  }`}
                >
                  Booking
                </span>
              </span>
            </a>
          </div>

          <div className="flex items-center gap-2">
            {waNumber && (
              <a
                href={`https://wa.me/${waNumber}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-10 items-center justify-center gap-2 rounded-full px-3.5 text-[11px] font-bold uppercase tracking-[0.12em] transition-all duration-300 hover:brightness-110 active:scale-[0.98] sm:px-4"
                style={{ backgroundColor: accent, color: accentFillText }}
                aria-label={`Chat with ${biz.name} on WhatsApp`}
              >
                <WhatsAppIcon className="h-4 w-4" />
                <span className="hidden sm:inline">WhatsApp</span>
              </a>
            )}
            <a href="/" className="hidden items-center lg:inline-flex" aria-label="Five9 home">
              <img src="/five9-logo.svg" alt="Five9" className="h-8 w-auto rounded-lg" />
            </a>
          </div>
        </div>
      </header>

      <main id="booking-content">
        <section
          aria-label="Booking overview"
          style={{ backgroundColor: isDark ? '#09090b' : accent + '0a' }}
        >
          <div className="mx-auto max-w-5xl px-5 py-10 sm:px-8 sm:py-14">
            <p
              className="text-[11px] font-bold uppercase tracking-[0.22em]"
              style={{ color: accentText }}
            >
              Secure checkout
            </p>
            <h1
              className={`mt-3 text-3xl font-semibold tracking-tight sm:text-4xl ${
                isDark ? 'text-white' : 'text-zinc-900'
              }`}
            >
              Complete your booking
            </h1>
            <p
              className={`mt-3 max-w-xl text-sm leading-relaxed sm:text-base ${
                isDark ? 'text-zinc-400' : 'text-zinc-600'
              }`}
            >
              Review your selection, choose how you want to pay, and send your request straight to {biz.name}.
            </p>
            <div
              className={`mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-[11px] font-semibold uppercase tracking-[0.12em] ${
                isDark ? 'text-zinc-400' : 'text-zinc-600'
              }`}
            >
              <span className="inline-flex items-center gap-2">
                <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: accentText }} />
                Card or bank transfer
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: accentText }} />
                Confirmation sent instantly
              </span>
            </div>
          </div>
        </section>

        {/* Banner ad. The wrapper collapses completely when the slot renders nothing. */}
        <div className="mx-auto w-full max-w-5xl px-5 pt-7 pb-5 empty:hidden sm:px-8 lg:pt-9 lg:pb-7">
          <AdContainer
            slug={biz.slug || slug}
            page="booking"
            placement="banner"
            accent={accent}
            enabled={adsEnabled}
            slot={AD_SLOT_TOP}
            format="horizontal"
            maxWidth="100%"
          />
        </div>

        <div className="mx-auto w-full max-w-5xl px-5 pb-16 pt-3 sm:px-8 lg:pt-5">
          <BookingForm
            biz={biz}
            selectedId={selectedId}
            selectedProducts={selectedProducts}
            productVariants={selectedProductVariants}
            selectedFood={selectedFood}
            foodVariants={selectedFoodVariants}
            onDeselect={() => setSelectedId('')}
            onProductDeselect={(id) => {
              if (id === 'all') {
                setSelectedProducts([]);
                setSelectedProductVariants({});
              } else {
                setSelectedProducts(prev => prev.filter(p => p !== id));
                setSelectedProductVariants(prev => {
                  const next = { ...prev };
                  delete next[id];
                  return next;
                });
              }
            }}
            onFoodDeselect={(id) => {
              if (id === 'all') {
                setSelectedFood([]);
                setSelectedFoodVariants({});
              } else {
                setSelectedFood(prev => prev.filter(f => f !== id));
                setSelectedFoodVariants(prev => {
                  const next = { ...prev };
                  delete next[id];
                  return next;
                });
              }
            }}
            selectedCar={selectedCar}
            onCarDeselect={() => setSelectedCar(null)}
            reference={reference}
          />

          <div
            className="mx-auto mt-12 flex max-w-2xl flex-col items-center gap-5 border-t pt-8 text-center"
            style={{ borderColor: line }}
          >
            <a
              href={`/${slug}`}
              className={`inline-flex items-center gap-2 text-xs font-semibold transition-opacity hover:opacity-70 ${mutedText}`}
            >
              <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
              </svg>
              Back to {biz.name}
            </a>
            <Five9Attribution accent={accent} dark={isDark} />
            <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-[10px] font-semibold uppercase tracking-[0.15em]">
              <a href="/privacy" className={`transition-opacity hover:opacity-70 ${mutedText}`}>
                Privacy
              </a>
              <a href="/terms" className={`transition-opacity hover:opacity-70 ${mutedText}`}>
                Terms
              </a>
              <span className={mutedText}>Secured by Paystack</span>
              <span className={mutedText}>Powered by Five9</span>
            </div>
          </div>
        </div>
      </main>

      {/* Fixed bottom banner on phones only. Self-gates and never renders at lg+. */}
      <StickyAd
        slug={biz.slug || slug}
        page="booking"
        accent={accent}
        enabled={adsEnabled}
        slot={AD_SLOT_STICKY_MOBILE}
      />
    </div>
  );
}
