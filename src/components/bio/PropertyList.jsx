import { useState } from 'react';
import { onAccent, readableAccent } from './siteUtils';
import DetailModal from '../ui/DetailModal';
import Lightbox from '../ui/Lightbox';

export default function PropertyList({ properties, selectedProperty, onSelect, accent }) {
  // Separate Rentals and Sales
  const rentals = properties.filter(p => p.type === 'rent');
  const sales = properties.filter(p => p.type === 'sale');

  return (
    <section className="px-6 mt-8 max-w-xl mx-auto">
      
      {/* --- RENTALS SECTION --- */}
      {rentals.length > 0 && (
        <>
          <h2 className="text-[11px] font-semibold text-blue-400 uppercase tracking-[0.2em] mb-4 px-1">
            Properties for Rent
          </h2>
          <div className="space-y-4 mb-8">
            {rentals.map((property) => (
              <PropertyCard
                key={property.id}
                property={property}
                active={selectedProperty?.id === property.id}
                accent={accent}
                onClick={() => onSelect(property)}
              />
            ))}
          </div>
        </>
      )}

      {/* --- SALES SECTION --- */}
      {sales.length > 0 && (
        <>
          <h2 className="text-[11px] font-semibold text-emerald-400 uppercase tracking-[0.2em] mb-4 px-1">
            Properties for Sale
          </h2>
          <div className="space-y-4">
            {sales.map((property) => (
              <PropertyCard
                key={property.id}
                property={property}
                active={selectedProperty?.id === property.id}
                accent={accent}
                onClick={() => onSelect(property)}
              />
            ))}
          </div>
        </>
      )}

      {properties.length === 0 && (
        <div className="text-center py-8 text-stone-500 text-sm">
          No properties available at the moment.
        </div>
      )}
    </section>
  );
}

function PropertyCard({ property, active, accent, onClick }) {
  const [isOpen, setIsOpen] = useState(false);
  const [isLightboxOpen, setIsLightboxOpen] = useState(false); 
  const [currentImgIndex, setCurrentImgIndex] = useState(0);
  
  const images = (property.images && property.images.length ? property.images : property.image ? [property.image] : []).filter(Boolean);
  const isRent = property.type === 'rent';
  const accentText = readableAccent(accent, true);
  const accentFillText = onAccent(accent);
  
  // Badge Colors
  const badgeColor = isRent 
    ? 'bg-blue-500/20 text-blue-300 border-blue-500/30' 
    : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30';

  // Card Styling
  const activeClasses = active 
    ? `bg-white/5 border-[${accent}] shadow-[0_0_0_1px_${accent}40]` 
    : 'border-white/5 hover:bg-white/[0.04]';

  return (
    <>
      {/* --- MAIN CARD --- */}
      <div
        className={`w-full rounded-2xl border transition-all duration-300 group relative overflow-hidden cursor-pointer bg-white/[0.02] ${activeClasses}`}
        style={active ? { borderColor: accent, boxShadow: `0 4px 20px -4px ${accent}20` } : {}}
        onClick={() => setIsOpen(true)} 
      >
        {/* Image Preview (Using 4:3 Aspect Ratio for Property) */}
        <div className="relative w-full aspect-[4/3] bg-black">
          <img 
            src={images[currentImgIndex]} 
            alt={property.name} 
            className="w-full h-full object-cover" 
          />
          <div className={`absolute top-3 left-3 px-2.5 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider border backdrop-blur-md ${badgeColor}`}>
            {isRent ? 'For Rent' : 'For Sale'}
          </div>
          <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
            <span className="text-white text-sm font-bold tracking-wide">Tap for Details</span>
          </div>
        </div>

        {/* Summary Content */}
        <div className="p-4">
          <div className="flex justify-between items-start mb-2">
            <div>
              <h3 className="font-bold leading-tight text-stone-200">{property.name}</h3>
              <p className="text-xs text-stone-500 mt-0.5">{property.location}</p>
            </div>
            <div className="text-right">
              <p className="text-xs text-stone-400">{isRent ? 'Monthly Rate' : 'Asking Price'}</p>
              <p className="text-lg font-bold" style={{ color: accent }}>
                {isRent 
                  ? `₦${property.price.toLocaleString()}` 
                  : `₦${(property.price / 1000).toFixed(0)}k`
                }
              </p>
            </div>
          </div>

          {/* Quick Specs */}
          <div className="flex items-center gap-4 text-[11px] text-stone-400 border-t border-white/5 pt-3">
            <span className="flex items-center gap-1">
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 001 1h-3m-6 0a1 1 0 00-1 1v2a1 1 0 001 1h3m-6 0a1 1 0 01-1-1v-2a1 1 0 001-1h3" /></svg>
              {property.beds}
            </span>
            <span className="flex items-center gap-1">
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 8V4m0 0h4M4 0v4m0 0h4M12 8V4m0 0h4M4 0v4m0 0h4" /></svg>
              {property.area}
            </span>
          </div>
        </div>
      </div>

      {/* --- DETAIL MODAL --- */}
      <DetailModal
        open={isOpen}
        onClose={() => setIsOpen(false)}
        theme="dark"
        accent={accent}
        images={images}
        imageIndex={currentImgIndex}
        onImageIndexChange={setCurrentImgIndex}
        onOpenLightbox={() => setIsLightboxOpen(true)}
        imageAlt={property.name}
        eyebrow={isRent ? 'Property for rent' : 'Property for sale'}
        title={property.name}
        badge={
          <span
            className="rounded-full bg-white/95 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.14em] shadow-sm"
            style={{ color: readableAccent(accent, false, '#ffffff') }}
          >
            {isRent ? 'For rent' : 'For sale'}
          </span>
        }
        footer={
          <div className="flex flex-col gap-4">
            <div className="flex items-baseline justify-between gap-3">
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-zinc-500">
                  {isRent ? 'Monthly rate' : 'Asking price'}
                </div>
                <div className="text-2xl font-semibold tabular-nums" style={{ color: accentText }}>
                  {"\u20A6"}{property.price.toLocaleString()}
                  {isRent && <span className="ml-1 text-sm font-medium text-zinc-500">/ mo</span>}
                </div>
              </div>
              {property.location && (
                <span className="max-w-[55%] truncate text-right text-xs text-zinc-400">
                  {property.location}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onClick(property);
                setIsOpen(false);
              }}
              className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full px-6 text-xs font-bold uppercase tracking-[0.12em] transition-all hover:brightness-110 active:scale-[0.98]"
              style={{ backgroundColor: accent, color: accentFillText }}
            >
              {isRent ? 'Proceed to book rental' : 'Proceed to book viewing'}
            </button>
          </div>
        }
      >
        <div className="space-y-5 sm:space-y-6">
          {property.description && (
            <p className="text-sm leading-relaxed text-zinc-400">{property.description}</p>
          )}

          <div className="border-t border-white/10 pt-5">
            <p className="mb-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-zinc-500">
              Property details
            </p>
            <div className="grid grid-cols-3 gap-3">
              {[
                { label: 'Bedrooms', value: property.beds ?? '-' },
                { label: 'Bathrooms', value: property.baths ?? '-' },
                { label: 'Area', value: property.area || '-' },
              ].map((spec) => (
                <div
                  key={spec.label}
                  className="rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3.5"
                >
                  <span className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-500">
                    {spec.label}
                  </span>
                  <span className="mt-1 block text-base font-semibold text-zinc-100">{spec.value}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </DetailModal>

      <Lightbox
        open={isLightboxOpen}
        onClose={() => setIsLightboxOpen(false)}
        images={images}
        index={currentImgIndex}
        onIndexChange={setCurrentImgIndex}
        alt={property.name}
        eyebrow={property.location || (isRent ? 'Property for rent' : 'Property for sale')}
        title={property.name}
        accent={accent}
      />
    </>
  );
}
