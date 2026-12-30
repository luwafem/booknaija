// src/components/bio/property/PropertyLayout.jsx
import PropertyHeader from './PropertyHeader';
import PropertyHero from './PropertyHero';
import PropertyEstates from './PropertyEstates';
import PropertyListings from './PropertyListings';
import PropertyAbout from './PropertyAbout';
import PropertyFooter from './PropertyFooter';
// Unified ad containers: one banner + one sticky-mobile per business page.
import AdContainer from '../../ads/AdContainer';
import StickyAd from '../../ads/StickyAd';
import Five9Attribution from '../../ads/Five9Attribution';
import {
  AD_SLOT_TOP,
  AD_SLOT_STICKY_MOBILE,
} from '../../ads/adSlots';

export default function PropertyLayout({ biz, accent, isDark, onSelectProperty }) {
  const estatesEnabled = biz.estatesEnabled === true;
  const propertiesEnabled = biz.propertiesEnabled === true;

  const rawEstates = biz.estates || [];
  const estates = rawEstates.slice().sort(function (a, b) {
    if (a.featured && !b.featured) return -1;
    if (!a.featured && b.featured) return 1;
    return 0;
  });

  const showEstates = estatesEnabled && estates.length > 0;
  const showProperties = propertiesEnabled && (biz.properties || []).length > 0;

  // Legacy admin kill-switch. The ad-free add-on is enforced server-side by
  // /api/ads/v1/serve (suppressed:true), so no client-side ad-free check here.
  const adsEnabled = biz.adsEnabled !== false;

  return (
    <>
      <link rel="preconnect" href="https://fonts.googleapis.com" />
      <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
      <link href="https://fonts.googleapis.com/css2?family=DM+Sans:ital,opsz,wght@0,9..40,300;0,9..40,400;0,9..40,500;0,9..40,600;0,9..40,700&display=swap" rel="stylesheet" />
      <style>{`body, body * { font-family: 'DM Sans', system-ui, -apple-system, sans-serif; }`}</style>
      <div className="min-h-screen scroll-smooth">
        <PropertyHeader biz={biz} accent={accent} isDark={isDark} />
        <PropertyHero biz={biz} accent={accent} isDark={isDark} />

        {/* ── BANNER AD (one container per page) ── */}
        <div className="px-6 sm:px-10 lg:px-14">
          <AdContainer
            slug={biz.slug}
            page="profile"
            placement="banner"
            accent={accent}
            enabled={adsEnabled}
            slot={AD_SLOT_TOP}
            format="horizontal"
            className="py-8 lg:py-12"
          />
        </div>

        {showProperties && (
          <PropertyListings
            biz={biz}
            accent={accent}
            isDark={isDark}
            onSelectProperty={onSelectProperty}
          />
        )}

        {showEstates && (
          <PropertyEstates
            biz={{ ...biz, estates }}
            accent={accent}
            isDark={isDark}
            onSelectProperty={onSelectProperty}
          />
        )}

        <PropertyAbout biz={biz} accent={accent} isDark={isDark} />

        <Five9Attribution accent={accent} dark={isDark} className="px-6 pb-6" />

        <PropertyFooter biz={biz} accent={accent} isDark={isDark} />
      </div>

      {/* ── STICKY MOBILE AD (one container per page) ── */}
      <StickyAd
        slug={biz.slug}
        page="profile"
        slot={AD_SLOT_STICKY_MOBILE}
        enabled={adsEnabled}
        accent={accent}
      />
    </>
  );
}
