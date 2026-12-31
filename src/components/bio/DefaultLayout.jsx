// src/components/bio/DefaultLayout.jsx
// Storefront website layout for non-property businesses: sticky top nav,
// wide hero, search and section bar, storefront sections (products, services,
// menu, vehicles), gallery, about/visit, FAQs and a multi-column footer.
import SiteHeader from './SiteHeader';
import HeroSection from './HeroSection';
import Gallery from './Gallery';
import ServiceList from './ServiceList';
import ProductList from './ProductList';
import FoodList from './FoodList';
import CarList from './CarList';
// Unified ad containers (one banner + one sticky per business page).
import AdContainer from '../ads/AdContainer';
import StickyAd from '../ads/StickyAd';
import Five9Attribution from '../ads/Five9Attribution';
import {
  AD_SLOT_TOP,
  AD_SLOT_STICKY_MOBILE,
} from '../ads/adSlots';
import { ClockIcon, MapPinIcon, PhoneIcon, WhatsAppIcon } from '../Icons';
import {
  buildMapEmbedUrl,
  buildMapLink,
  formatWhatsAppNumber,
  getInitials,
  onAccent,
  readableAccent,
} from './siteUtils';

function SiteSection({
  id,
  label,
  tinted = false,
  isDark = false,
  accent = '#c8a97e',
  className = '',
  children,
  ...rest
}) {
  return (
    <section
      id={id}
      aria-label={label}
      className={`scroll-mt-20 sm:scroll-mt-24 ${className}`}
      style={
        tinted
          ? { backgroundColor: isDark ? 'rgba(255,255,255,0.025)' : accent + '06' }
          : undefined
      }
      {...rest}
    >
      <div className="mx-auto w-full max-w-7xl px-5 py-14 sm:px-8 sm:py-16 lg:px-12 lg:py-20">
        {children}
      </div>
    </section>
  );
}

function SectionHeader({ title, accent, isDark }) {
  const accentText = readableAccent(accent, isDark);
  return (
    <div className="mb-8 sm:mb-10">
      <h2
        className={`text-2xl font-semibold tracking-tight sm:text-3xl lg:text-4xl ${
          isDark ? 'text-white' : 'text-zinc-900'
        }`}
      >
        {title}
      </h2>
      <span
        aria-hidden="true"
        className="mt-4 block h-1 w-12 rounded-full"
        style={{ backgroundColor: accentText }}
      />
    </div>
  );
}

function LoadMoreButton({ onClick, loading, label, loadingLabel, accent, isDark }) {
  const accentText = readableAccent(accent, isDark);
  return (
    <div className="mt-10 flex justify-center">
      <button
        type="button"
        onClick={onClick}
        disabled={loading}
        className="inline-flex items-center justify-center rounded-full px-7 py-3.5 text-[11px] font-bold uppercase tracking-[0.14em] transition-all duration-300 hover:brightness-110 active:scale-[0.98] disabled:cursor-wait disabled:opacity-60"
        style={{
          border: `1px solid ${isDark ? 'rgba(255,255,255,0.16)' : 'rgba(24,24,27,0.14)'}`,
          color: accentText,
          backgroundColor: accent + '0a',
        }}
      >
        {loading ? loadingLabel : label}
      </button>
    </div>
  );
}

export default function DefaultLayout({
  biz,
  accent,
  isDark,
  searchQuery,
  setSearchQuery,
  isSearchActive,
  activeService,
  activeProducts,
  activeFood,
  activeCar,
  handleServiceSelect,
  handleProductSelect,
  handleFoodSelect,
  handleCarSelect,
  showServices,
  showProducts,
  showFood,
  showCars,
  displayServices,
  displayProducts,
  displayFood,
  displayCars,
  servicesHasMore,
  loadMoreServices,
  servicesLoading,
  productsHasMore,
  loadMoreProducts,
  productsLoading,
  foodHasMore,
  loadMoreFood,
  foodLoading,
  carsHasMore,
  loadMoreCars,
  carsLoading,
  faqs = [],
  handleSearch,
  clearSearch,
  getCart,
  slug,
}) {
  // Local fallback so this component doesn't crash if a caller forgets to
  // pass setSearchQuery.
  const updateSearchQuery = setSearchQuery || (() => {});

  // Every profile page renders exactly one banner container and one
  // sticky-mobile container. `adsEnabled === false` is the admin kill
  // switch (render nothing at all). The ad-free add-on and expired/flight
  // rules are enforced server-side by the serve API at request time.
  const adsEnabled = biz.adsEnabled !== false;

  const accentText = readableAccent(accent, isDark);
  const line = isDark ? 'rgba(255,255,255,0.09)' : 'rgba(24,24,27,0.09)';
  const strongLine = isDark ? 'rgba(255,255,255,0.16)' : 'rgba(24,24,27,0.14)';

  const waNumber = formatWhatsAppNumber(biz.whatsapp || biz.phone);
  const hasGallery = Array.isArray(biz.gallery) && biz.gallery.length > 0;
  const hasMap = Boolean(biz.location || (biz.lat && biz.lng));
  const hasVisit = Boolean(hasMap || biz.hours);
  const hasAbout = Boolean(biz.bio) || hasVisit;

  const shopLabel = showServices ? 'Products' : 'Shop';
  const commerceTarget = showProducts
    ? 'products'
    : showServices
    ? 'services'
    : showFood
    ? 'menu'
    : showCars
    ? 'vehicles'
    : '';
  const primaryLabel = showProducts
    ? showServices
      ? 'Shop products'
      : 'Shop now'
    : showServices
    ? 'Book a service'
    : showFood
    ? 'View menu'
    : showCars
    ? 'View vehicles'
    : '';

  const sections = [
    showProducts && { id: 'products', label: shopLabel },
    showServices && { id: 'services', label: 'Services' },
    showFood && { id: 'menu', label: 'Menu' },
    showCars && { id: 'vehicles', label: 'Vehicles' },
    hasGallery && { id: 'gallery', label: 'Gallery' },
    hasAbout && { id: 'about', label: 'About' },
    faqs.length > 0 && { id: 'faq', label: 'FAQs' },
  ].filter(Boolean);

  // Header nav keeps to the most useful links so it never crowds the logo
  // or contact buttons on laptop widths. All sections stay reachable from
  // the category bar below the hero and from the footer.
  const navItems = [
    showProducts && { id: 'products', label: shopLabel },
    showServices && { id: 'services', label: 'Services' },
    showFood && { id: 'menu', label: 'Menu' },
    showCars && { id: 'vehicles', label: 'Vehicles' },
    hasAbout && { id: 'about', label: 'About' },
    faqs.length > 0 && { id: 'faq', label: 'FAQs' },
    hasGallery && { id: 'gallery', label: 'Gallery' },
  ]
    .filter(Boolean)
    .slice(0, 5);

  // Alternate plain and accent-tinted bands only across sections that actually
  // render, so two tinted or two plain sections never sit against each other.
  const sectionOrder = [
    showProducts && 'products',
    showServices && 'services',
    showFood && 'menu',
    showCars && 'vehicles',
    hasGallery && 'gallery',
    hasAbout && 'about',
    faqs.length > 0 && 'faq',
  ].filter(Boolean);
  const tintSection = (id) => sectionOrder.indexOf(id) % 2 === 0;

  const scrollToSection = (id) => {
    if (typeof document === 'undefined') return;
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    handleSearch?.(e);
    if (!searchQuery || !searchQuery.trim()) return;
    // Wait one frame so the filtered sections have rendered, then bring
    // the first storefront section that still has results into view.
    window.requestAnimationFrame(() => {
      const firstVisible = ['products', 'services', 'menu', 'vehicles']
        .map((id) => document.getElementById(id))
        .find(Boolean);
      if (firstVisible) firstVisible.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  const headingText = isDark ? 'text-white' : 'text-zinc-900';
  const bodyText = isDark ? 'text-zinc-300' : 'text-zinc-600';
  const mutedText = isDark ? 'text-zinc-400' : 'text-zinc-500';
  const cardBg = isDark ? 'rgba(255,255,255,0.03)' : '#ffffff';
  const searchIconColor = searchQuery
    ? accentText
    : isDark
    ? '#a1a1aa'
    : '#71717a';
  const hasAnyCommerce = Boolean(showProducts || showServices || showFood || showCars);
  const socials = biz.socials || {};
  const logo = biz.logo || biz.avatar;
  const initials = getInitials(biz.name) || 'F9';
  const footerAccentText = readableAccent(accent, isDark, isDark ? '#111114' : '#fafafa');

  const visitCard = hasVisit ? (
    <div id="location-map" className="scroll-mt-28">
      <div
        className="overflow-hidden rounded-3xl"
        style={{ backgroundColor: cardBg, border: `1px solid ${line}` }}
      >
        {hasMap && (
          <iframe
            title={`${biz.name} location on Google Maps`}
            src={buildMapEmbedUrl(biz)}
            className="h-56 w-full border-0 sm:h-64"
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
            allowFullScreen
          />
        )}
        <div className="space-y-5 p-6">
          {biz.location && (
            <div className="flex items-start gap-3">
              <span
                className="mt-0.5 flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full"
                style={{ backgroundColor: accent + '14', color: accentText }}
              >
                <MapPinIcon className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p
                  className="text-[10px] font-bold uppercase tracking-[0.16em]"
                  style={{ color: accentText }}
                >
                  Location
                </p>
                <p className={`mt-0.5 text-sm leading-relaxed ${headingText}`}>
                  {biz.location}
                </p>
              </div>
            </div>
          )}
          {biz.hours && (
            <div className="flex items-start gap-3">
              <span
                className="mt-0.5 flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full"
                style={{ backgroundColor: accent + '14', color: accentText }}
              >
                <ClockIcon className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p
                  className="text-[10px] font-bold uppercase tracking-[0.16em]"
                  style={{ color: accentText }}
                >
                  Opening hours
                </p>
                <p className={`mt-0.5 text-sm leading-relaxed ${headingText}`}>
                  <time itemProp="openingHours">{biz.hours}</time>
                </p>
              </div>
            </div>
          )}
          {hasMap && (
            <a
              href={buildMapLink(biz)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex w-full items-center justify-center gap-2 rounded-full px-5 py-3 text-[11px] font-bold uppercase tracking-[0.12em] transition-all duration-300 hover:brightness-110 active:scale-[0.98] sm:w-auto"
              style={{
                backgroundColor: accent + '12',
                color: isDark ? '#ffffff' : '#18181b',
                border: `1px solid ${strongLine}`,
              }}
            >
              Open in Google Maps
              <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M7 17L17 7M9 7h8v8" />
              </svg>
            </a>
          )}
        </div>
      </div>
    </div>
  ) : null;

  return (
    <>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[60] focus:rounded-full focus:px-4 focus:py-2 focus:text-sm focus:font-semibold"
        style={{ backgroundColor: accent, color: onAccent(accent) }}
      >
        Skip to content
      </a>

      <div
        className={`min-h-screen ${
          isDark ? 'bg-zinc-950 text-zinc-100' : 'bg-white text-zinc-900'
        }`}
      >
        <SiteHeader
          biz={biz}
          accent={accent}
          isDark={isDark}
          navItems={navItems}
          waNumber={waNumber}
          onNavigate={scrollToSection}
        />

        <main id="main-content">
          <HeroSection
            biz={biz}
            accent={accent}
            isDark={isDark}
            waNumber={waNumber}
            primaryLabel={primaryLabel}
            primaryTarget={commerceTarget}
            onNavigate={scrollToSection}
            showTrust={hasAnyCommerce}
          />

          {/* Banner ad (one container per page). It sits directly under the
              hero so it never separates the search bar from shop results.
              The wrapper collapses completely when the slot renders nothing. */}
          <div className="mx-auto w-full max-w-7xl px-5 pt-7 pb-5 empty:hidden sm:px-8 lg:px-12 lg:pt-9 lg:pb-7">
            <AdContainer
              slug={biz.slug || slug}
              page="profile"
              placement="banner"
              accent={accent}
              enabled={adsEnabled}
              slot={AD_SLOT_TOP}
              format="horizontal"
              maxWidth="100%"
            />
          </div>

          {/* Search and section bar */}
          <section
            aria-label="Search and browse"
            className={`border-y ${isDark ? 'bg-zinc-900/60' : 'bg-zinc-50'}`}
            style={{ borderColor: line }}
          >
            <div className="mx-auto w-full max-w-7xl px-5 py-5 sm:px-8 lg:px-12">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <form
                  onSubmit={handleSearchSubmit}
                  role="search"
                  aria-label="Search services and products"
                  className="relative w-full lg:max-w-xl"
                >
                  <label htmlFor="business-search" className="sr-only">
                    Search by name, code, or description
                  </label>
                  <span
                    className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-4"
                    aria-hidden="true"
                  >
                    <svg
                      className="h-4 w-4"
                      style={{ color: searchIconColor }}
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth="1.8"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                      />
                    </svg>
                  </span>
                  <input
                    id="business-search"
                    type="search"
                    value={searchQuery}
                    onChange={(e) => updateSearchQuery(e.target.value)}
                    placeholder="Search products, services, or codes..."
                    className="w-full rounded-full border py-3 pl-11 pr-11 text-sm transition-all duration-300 focus:outline-none focus-visible:ring-2"
                    style={{
                      backgroundColor: cardBg,
                      borderColor: searchQuery ? accentText : strongLine,
                      color: isDark ? '#ffffff' : '#0a0a0a',
                      '--tw-ring-color': accent + '40',
                    }}
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={clearSearch}
                      className="absolute inset-y-0 right-0 flex items-center pr-4 transition-opacity hover:opacity-70"
                      style={{ color: accentText }}
                      aria-label="Clear search"
                    >
                      <svg
                        className="h-4 w-4"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        strokeWidth="2"
                      >
                        <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                      </svg>
                    </button>
                  )}
                </form>

                {sections.length > 0 && (
                  <nav aria-label="Browse sections" className="flex flex-wrap items-center gap-2">
                    {sections.map((section) => (
                      <button
                        key={section.id}
                        type="button"
                        onClick={() => scrollToSection(section.id)}
                        className="rounded-full px-4 py-2 text-[11px] font-bold uppercase tracking-[0.12em] transition-all duration-300 hover:brightness-95 active:scale-[0.98]"
                        style={{
                          backgroundColor: cardBg,
                          border: `1px solid ${strongLine}`,
                          color: isDark ? '#e4e4e7' : '#3f3f46',
                        }}
                      >
                        {section.label}
                      </button>
                    ))}
                  </nav>
                )}
              </div>

              {isSearchActive && searchQuery && (
                <div
                  className="mt-4 flex flex-wrap items-center justify-between gap-3"
                  role="status"
                  aria-live="polite"
                >
                  <p
                    className="text-[11px] font-bold uppercase tracking-[0.14em]"
                    style={{ color: accentText }}
                  >
                    Showing results for &ldquo;{searchQuery}&rdquo;
                  </p>
                  <button
                    type="button"
                    onClick={clearSearch}
                    className="text-xs font-semibold transition-opacity hover:opacity-70"
                    style={{ color: accentText }}
                  >
                    Clear search
                  </button>
                </div>
              )}
            </div>
          </section>

          {/* Empty search state */}
          {isSearchActive && !hasAnyCommerce && (
            <div
              className="mx-auto w-full max-w-7xl px-5 py-16 text-center sm:px-8 lg:px-12 lg:py-24"
              role="status"
            >
              <div
                className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-full"
                style={{ backgroundColor: accent + '0d', boxShadow: `0 0 0 1px ${line}` }}
              >
                <svg
                  className="h-6 w-6"
                  style={{ color: accentText }}
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth="1.5"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                  />
                </svg>
              </div>
              <h2 className={`text-xl font-semibold tracking-tight sm:text-2xl ${headingText}`}>
                No results for &ldquo;{searchQuery}&rdquo;
              </h2>
              <p className={`mx-auto mt-2 max-w-md text-sm leading-relaxed ${bodyText}`}>
                Try a different product name, service, or code.
              </p>
              <button
                type="button"
                onClick={clearSearch}
                className="mt-6 inline-flex items-center justify-center rounded-full px-6 py-3 text-[11px] font-bold uppercase tracking-[0.14em] transition-all duration-300 hover:brightness-110 active:scale-[0.98]"
                style={{ backgroundColor: accent, color: onAccent(accent) }}
              >
                View everything
              </button>
            </div>
          )}

          {/* PRODUCTS / SHOP */}
          {showProducts && (
            <SiteSection
              id="products"
              label={showServices ? 'Products' : 'Shop'}
              tinted={tintSection('products')}
              isDark={isDark}
              accent={accent}
              itemScope
              itemType="https://schema.org/ItemList"
            >
              <meta itemProp="name" content={`${biz.name} Products`} />
              <meta itemProp="numberOfItems" content={displayProducts.length} />
              <SectionHeader
                title={showServices ? 'Products' : 'Shop'}
                accent={accent}
                isDark={isDark}
              />
              <ProductList
                products={displayProducts}
                selectedProducts={activeProducts}
                onSelect={handleProductSelect}
                accent={accent}
                label={shopLabel}
                location={biz.location}
                theme={isDark ? 'dark' : 'light'}
              />
              {!isSearchActive && productsHasMore && (
                <LoadMoreButton
                  onClick={loadMoreProducts}
                  loading={productsLoading}
                  label="Load more products"
                  loadingLabel="Loading products..."
                  accent={accent}
                  isDark={isDark}
                />
              )}
            </SiteSection>
          )}

          {/* SERVICES */}
          {showServices && (
            <SiteSection
              id="services"
              label="Services"
              tinted={tintSection('services')}
              isDark={isDark}
              accent={accent}
              itemScope
              itemType="https://schema.org/ItemList"
            >
              <meta itemProp="name" content={`${biz.name} Services`} />
              <meta itemProp="numberOfItems" content={displayServices.length} />
              <SectionHeader title="Services" accent={accent} isDark={isDark} />
              <ServiceList
                services={displayServices}
                selectedId={activeService}
                onSelect={handleServiceSelect}
                accent={accent}
                location={biz.location}
                theme={isDark ? 'dark' : 'light'}
              />
              {!isSearchActive && servicesHasMore && (
                <LoadMoreButton
                  onClick={loadMoreServices}
                  loading={servicesLoading}
                  label="Load more services"
                  loadingLabel="Loading services..."
                  accent={accent}
                  isDark={isDark}
                />
              )}
            </SiteSection>
          )}

          {/* FOOD / MENU */}
          {showFood && (
            <SiteSection
              id="menu"
              label="Menu"
              tinted={tintSection('menu')}
              isDark={isDark}
              accent={accent}
              itemScope
              itemType="https://schema.org/ItemList"
            >
              <meta itemProp="name" content={`${biz.name} Menu`} />
              <meta itemProp="numberOfItems" content={displayFood.length} />
              <SectionHeader title="Menu" accent={accent} isDark={isDark} />
              <FoodList
                food={displayFood}
                selectedFood={activeFood}
                foodVariants={getCart().foodVariants || {}}
                onSelect={handleFoodSelect}
                accent={accent}
                location={biz.location}
                theme={isDark ? 'dark' : 'light'}
              />
              {!isSearchActive && foodHasMore && (
                <LoadMoreButton
                  onClick={loadMoreFood}
                  loading={foodLoading}
                  label="Load more menu items"
                  loadingLabel="Loading menu..."
                  accent={accent}
                  isDark={isDark}
                />
              )}
            </SiteSection>
          )}

          {/* CARS / VEHICLES */}
          {showCars && (
            <SiteSection
              id="vehicles"
              label="Vehicles"
              tinted={tintSection('vehicles')}
              isDark={isDark}
              accent={accent}
              itemScope
              itemType="https://schema.org/ItemList"
            >
              <meta itemProp="name" content={`${biz.name} Vehicles`} />
              <meta itemProp="numberOfItems" content={displayCars.length} />
              <SectionHeader title="Vehicles" accent={accent} isDark={isDark} />
              <CarList
                cars={displayCars}
                selectedCar={activeCar ? (biz.cars || []).find((c) => c.id === activeCar) : null}
                onSelect={handleCarSelect}
                accent={accent}
                location={biz.location}
                theme={isDark ? 'dark' : 'light'}
              />
              {!isSearchActive && carsHasMore && (
                <LoadMoreButton
                  onClick={loadMoreCars}
                  loading={carsLoading}
                  label="Load more vehicles"
                  loadingLabel="Loading vehicles..."
                  accent={accent}
                  isDark={isDark}
                />
              )}
            </SiteSection>
          )}

          {/* GALLERY */}
          {hasGallery && (
            <SiteSection
              id="gallery"
              label="Photo gallery"
              tinted={tintSection('gallery')}
              isDark={isDark}
              accent={accent}
              itemScope
              itemType="https://schema.org/ImageGallery"
            >
              <meta itemProp="name" content={`${biz.name} Gallery`} />
              <SectionHeader title="Gallery" accent={accent} isDark={isDark} />
              <Gallery
                gallery={biz.gallery}
                accent={accent}
                location={biz.location}
                theme={isDark ? 'dark' : 'light'}
              />
            </SiteSection>
          )}

          {/* ABOUT + VISIT */}
          {hasAbout && (
            <SiteSection id="about" label={`About ${biz.name}`} tinted={tintSection('about')} isDark={isDark} accent={accent}>
              {biz.bio ? (
                <div className={`grid gap-10 ${hasVisit ? 'lg:grid-cols-12 lg:gap-12' : ''}`}>
                  <div className={hasVisit ? 'lg:col-span-7' : 'max-w-3xl'}>
                    <SectionHeader title={`About ${biz.name}`} accent={accent} isDark={isDark} />
                    <p className={`whitespace-pre-line text-[15px] leading-[1.9] sm:text-base ${bodyText}`}>
                      {biz.bio}
                    </p>
                  </div>
                  {hasVisit && <div className="lg:col-span-5">{visitCard}</div>}
                </div>
              ) : (
                <div className="max-w-2xl">{visitCard}</div>
              )}
            </SiteSection>
          )}

          {/* FAQ */}
          {faqs.length > 0 && (
            <SiteSection id="faq" label="Frequently Asked Questions" tinted={tintSection('faq')} isDark={isDark} accent={accent}>
              <SectionHeader
                title="Frequently asked questions"
                accent={accent}
                isDark={isDark}
              />
              <div className="max-w-3xl space-y-3">
                {faqs.map((faq, index) => (
                  <details
                    key={index}
                    className="group rounded-2xl transition-colors"
                    style={{ backgroundColor: cardBg, border: `1px solid ${line}` }}
                  >
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 sm:px-6 sm:py-5 [&::-webkit-details-marker]:hidden">
                      <span className={`text-sm font-semibold leading-snug sm:text-base ${headingText}`}>
                        {faq.q}
                      </span>
                      <span
                        className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full transition-transform duration-300 group-open:rotate-45"
                        style={{ backgroundColor: accent + '14', color: accentText }}
                        aria-hidden="true"
                      >
                        <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M12 5v14M5 12h14" />
                        </svg>
                      </span>
                    </summary>
                    <div className="px-5 pb-5 sm:px-6 sm:pb-6">
                      <p className={`text-sm leading-relaxed ${bodyText}`}>{faq.a}</p>
                    </div>
                  </details>
                ))}
              </div>
            </SiteSection>
          )}
        </main>

        {/* FOOTER */}
        <footer
          className={`border-t ${isDark ? 'bg-zinc-900/50' : 'bg-zinc-50'}`}
          style={{ borderColor: line }}
        >
          <div className="mx-auto w-full max-w-7xl px-5 py-12 sm:px-8 lg:px-12 lg:py-16">
            <div className={`grid gap-10 ${sections.length > 0 ? 'md:grid-cols-12' : 'md:grid-cols-2'}`}>
              {/* Brand */}
              <div className={sections.length > 0 ? 'md:col-span-5' : ''}>
                <div className="flex items-center gap-3">
                  <span
                    className="flex h-11 w-11 flex-shrink-0 items-center justify-center overflow-hidden rounded-2xl text-sm font-bold"
                    style={{
                      backgroundColor: accent + '14',
                      border: `1px solid ${strongLine}`,
                      color: accentText,
                    }}
                  >
                    {logo ? (
                      <img
                        src={logo}
                        alt={`${biz.name} logo`}
                        className="h-full w-full object-cover"
                        loading="lazy"
                        decoding="async"
                      />
                    ) : (
                      initials
                    )}
                  </span>
                  <div className="min-w-0">
                    <p className={`truncate text-base font-semibold tracking-tight ${headingText}`}>
                      {biz.name}
                    </p>
                    {biz.tagline && (
                      <p
                        className="truncate text-[10px] font-bold uppercase tracking-[0.16em]"
                        style={{ color: accentText }}
                      >
                        {biz.tagline}
                      </p>
                    )}
                  </div>
                </div>
                {biz.bio && (
                  <p className={`mt-4 max-w-sm text-sm leading-relaxed line-clamp-3 ${bodyText}`}>
                    {biz.bio}
                  </p>
                )}
                {(socials.instagram || socials.tiktok) && (
                  <div className="mt-5 flex items-center gap-2.5">
                    {socials.instagram && (
                      <a
                        href={socials.instagram}
                        target="_blank"
                        rel="noreferrer"
                        className="flex h-10 w-10 items-center justify-center rounded-full transition-opacity hover:opacity-80"
                        style={{ backgroundColor: cardBg, border: `1px solid ${strongLine}`, color: accentText }}
                        aria-label={`Follow ${biz.name} on Instagram`}
                      >
                        <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                          <rect x="2" y="2" width="20" height="20" rx="5" />
                          <circle cx="12" cy="12" r="5" />
                          <circle cx="17.5" cy="6.5" r="1.5" fill="currentColor" stroke="none" />
                        </svg>
                      </a>
                    )}
                    {socials.tiktok && (
                      <a
                        href={socials.tiktok}
                        target="_blank"
                        rel="noreferrer"
                        className="flex h-10 w-10 items-center justify-center rounded-full transition-opacity hover:opacity-80"
                        style={{ backgroundColor: cardBg, border: `1px solid ${strongLine}`, color: accentText }}
                        aria-label={`Follow ${biz.name} on TikTok`}
                      >
                        <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor">
                          <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-2.88 2.5 2.89 2.89 0 0 1 0-5.78 2.92 2.92 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1-.1z" />
                        </svg>
                      </a>
                    )}
                  </div>
                )}
              </div>

              {/* On this page */}
              {sections.length > 0 && (
                <div className="md:col-span-3">
                  <p
                    className="text-[10px] font-bold uppercase tracking-[0.2em]"
                    style={{ color: footerAccentText }}
                  >
                    On this page
                  </p>
                  <ul className="mt-4 space-y-2.5">
                    {sections.map((section) => (
                      <li key={section.id}>
                        <button
                          type="button"
                          onClick={() => scrollToSection(section.id)}
                          className={`text-sm transition-opacity hover:opacity-70 ${bodyText}`}
                        >
                          {section.label}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Contact */}
              <div className={sections.length > 0 ? 'md:col-span-4' : ''}>
                <p
                  className="text-[10px] font-bold uppercase tracking-[0.2em]"
                  style={{ color: footerAccentText }}
                >
                  Contact
                </p>
                <ul className="mt-4 space-y-3">
                  {biz.location && (
                    <li className={`flex items-start gap-2.5 text-sm leading-relaxed ${bodyText}`}>
                      <span className="mt-0.5 flex flex-shrink-0" style={{ color: footerAccentText }}>
                        <MapPinIcon className="h-4 w-4" />
                      </span>
                      <span>{biz.location}</span>
                    </li>
                  )}
                  {biz.hours && (
                    <li className={`flex items-start gap-2.5 text-sm leading-relaxed ${bodyText}`}>
                      <span className="mt-0.5 flex flex-shrink-0" style={{ color: footerAccentText }}>
                        <ClockIcon className="h-4 w-4" />
                      </span>
                      <span>{biz.hours}</span>
                    </li>
                  )}
                </ul>
                {(biz.phone || waNumber) && (
                  <div className="mt-5 flex flex-wrap gap-2.5">
                    {waNumber && (
                      <a
                        href={`https://wa.me/${waNumber}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center justify-center gap-2 rounded-full px-5 py-3 text-[11px] font-bold uppercase tracking-[0.12em] transition-all duration-300 hover:brightness-110 active:scale-[0.98]"
                        style={{ backgroundColor: accent, color: onAccent(accent) }}
                      >
                        <WhatsAppIcon className="h-4 w-4" />
                        WhatsApp
                      </a>
                    )}
                    {biz.phone && (
                      <a
                        href={`tel:${biz.phone}`}
                        className="inline-flex items-center justify-center gap-2 rounded-full px-5 py-3 text-[11px] font-bold uppercase tracking-[0.12em] transition-opacity hover:opacity-70"
                        style={{ border: `1px solid ${strongLine}`, color: isDark ? '#ffffff' : '#18181b' }}
                      >
                        <span className="flex" style={{ color: footerAccentText }}>
                          <PhoneIcon className="h-4 w-4" />
                        </span>
                        Call
                      </a>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div
              className="mt-12 flex flex-col items-center gap-5 border-t pt-8 text-center"
              style={{ borderColor: line }}
            >
              <Five9Attribution accent={accent} dark={isDark} />
              <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-[10px] font-semibold uppercase tracking-[0.15em]">
                <a href="/privacy" className="transition-opacity hover:opacity-70" style={{ color: mutedText }}>
                  Privacy
                </a>
                <a href="/terms" className="transition-opacity hover:opacity-70" style={{ color: mutedText }}>
                  Terms
                </a>
                <span style={{ color: mutedText }}>Secured by Paystack</span>
                <span style={{ color: mutedText }}>Powered by Five9</span>
              </div>
            </div>
          </div>
        </footer>
      </div>

      {/* Fixed bottom banner on phones only. Self-gates on scroll position
          and dwell time, and never renders at lg+. Lives outside the page
          wrapper so it is never clipped. */}
      <StickyAd
        slug={biz.slug || slug}
        page="profile"
        slot={AD_SLOT_STICKY_MOBILE}
        enabled={adsEnabled}
        accent={accent}
      />
    </>
  );
}
