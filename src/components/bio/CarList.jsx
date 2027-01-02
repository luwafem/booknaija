import { useState, useEffect } from 'react';
import { onAccent, readableAccent } from './siteUtils';
import DetailModal from '../ui/DetailModal';
import Lightbox from '../ui/Lightbox';

export default function CarList({ cars, selectedCar, onSelect, accent, location, theme }) {
  const isDark = theme === 'dark';
  const accentText = readableAccent(accent, isDark);
  const accentFillText = onAccent(accent);
  
  const [activeTab, setActiveTab] = useState('all');
  const [sortOrder, setSortOrder] = useState('none');
  const [isSortOpen, setIsSortOpen] = useState(false);

  const handleTabChange = (tab) => {
    setActiveTab(tab);
    setSortOrder('none');
  };

  // Close sort dropdown when clicking outside or pressing Escape
  useEffect(() => {
    if (!isSortOpen) return undefined;
    const handleClickOutside = () => setIsSortOpen(false);
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setIsSortOpen(false);
    };
    document.addEventListener('click', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('click', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isSortOpen]);

  let displayedCars = cars;
  if (activeTab === 'rent') displayedCars = displayedCars.filter(c => c.type === 'rent');
  if (activeTab === 'sale') displayedCars = displayedCars.filter(c => c.type === 'sale');

  if (sortOrder === 'asc' || sortOrder === 'desc') {
    displayedCars = [...displayedCars].sort((a, b) => {
      return sortOrder === 'asc' ? a.price - b.price : b.price - a.price;
    });
  }

  const getSortLabel = () => {
    if (sortOrder === 'asc') return 'Low to High';
    if (sortOrder === 'desc') return 'High to Low';
    return 'Sort by Price';
  };

  const sortOptions = [
    { value: 'none', label: 'Default' },
    { value: 'asc', label: 'Price: Low to High' },
    { value: 'desc', label: 'Price: High to Low' },
  ];

  const dropdownBg = isDark
    ? 'border-white/10 bg-zinc-900 shadow-xl shadow-black/40'
    : 'border-zinc-200 bg-white shadow-xl shadow-zinc-900/10';
  const activeOpt = isDark ? 'bg-white/10 text-white' : 'bg-zinc-100 text-zinc-900';
  const inactiveOpt = isDark
    ? 'text-zinc-400 hover:bg-white/[0.06] hover:text-white'
    : 'text-zinc-600 hover:bg-zinc-50 hover:text-zinc-900';

  return (
    <div>
      {/* ─── CONTROLS: TABS & SORT ─── */}
      {cars.length > 0 && (
        <div className="flex flex-wrap items-center justify-center gap-2 mb-8">
          
          {/* Filter Tabs */}
          {['all', 'rent', 'sale'].map((tab) => (
            <button
              key={tab}
              onClick={() => handleTabChange(tab)}
              className="px-5 py-2.5 text-[11px] font-semibold tracking-[0.1em] uppercase transition-all duration-300 rounded-full hover:opacity-80"
              style={activeTab === tab ? { backgroundColor: accent, color: accentFillText } : { color: accentText }}
            >
              {tab === 'all' ? 'All Vehicles' : tab === 'rent' ? 'For Rent' : 'For Sale'}
            </button>
          ))}

          {/* Custom Sort Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); setIsSortOpen(!isSortOpen); }}
              aria-haspopup="menu"
              aria-expanded={isSortOpen}
              className="px-5 py-2.5 text-[11px] font-semibold tracking-[0.1em] uppercase transition-all duration-300 rounded-full inline-flex items-center gap-2 hover:opacity-80"
              style={{ color: accentText }}
            >
              {getSortLabel()}
              <svg
                className={`w-3 h-3 transition-transform duration-200 ${isSortOpen ? 'rotate-180' : ''}`}
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2.5}
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
              </svg>
            </button>

            {/* Dropdown Menu */}
            <div
              role="menu"
              aria-label="Sort vehicles"
              className={`absolute left-1/2 top-full z-40 mt-2 min-w-[210px] origin-top -translate-x-1/2 rounded-2xl border p-1.5 transition-all duration-200 ${
                isSortOpen ? 'visible scale-100 opacity-100' : 'invisible scale-95 opacity-0'
              } ${dropdownBg}`}
              onClick={(e) => e.stopPropagation()}
            >
              {sortOptions.map((opt) => {
                const active = sortOrder === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="menuitemradio"
                    aria-checked={active}
                    onClick={() => { setSortOrder(opt.value); setIsSortOpen(false); }}
                    className={`flex w-full items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-left text-xs font-medium transition-colors duration-200 ${
                      active ? activeOpt : inactiveOpt
                    }`}
                  >
                    {opt.label}
                    {active && (
                      <svg className="h-3.5 w-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                      </svg>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

        </div>
      )}

      {/* ─── CAR GRID ─── */}
      {displayedCars.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6 items-start">
          {displayedCars.map((car) => (
            <CarCard
              key={car.id}
              car={car}
              active={selectedCar?.id === car.id}
              accent={accent}
              onClick={() => onSelect(car)}
              location={location}
              theme={theme}
            />
          ))}
        </div>
      ) : cars.length > 0 ? (
        <div className="text-center py-16">
          <div className="w-16 h-16 rounded-full mx-auto mb-6 flex items-center justify-center" style={{ backgroundColor: accent + '08', boxShadow: "0 0 0 1px " + accent + '20' }}>
            <svg className="w-6 h-6" style={{ color: accent + '50' }} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.5"><path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
          </div>
          <p className={"text-sm font-medium mb-2 " + (isDark ? 'text-zinc-400' : 'text-gray-500')}>
            No vehicles found in this category.
          </p>
          <button 
            onClick={() => { handleTabChange('all'); }} 
            className="text-xs font-semibold tracking-wide px-5 py-2 rounded-full transition-all duration-300 hover:opacity-80"
            style={{ backgroundColor: accent + '15', color: accentText }}
          >
            View All Vehicles
          </button>
        </div>
      ) : (
        <div className="text-center py-20">
          <div className="w-16 h-16 rounded-full mx-auto mb-6 flex items-center justify-center" style={{ backgroundColor: accent + '08', boxShadow: "0 0 0 1px " + accent + '20' }}>
            <svg className="w-6 h-6" style={{ color: accent + '50' }} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.5"><path strokeLinecap="round" strokeLinejoin="round" d="M8 17h.01M16 17h.01M3 11l1.5-5A2 2 0 016.4 4h11.2a2 2 0 011.9 2.5L21 17M3 11V9a4 4 0 014-4h.01M21 17v-2.4a4 4 0 00-3.6-3.96M14 6l-2 4h6" /></svg>
          </div>
          <p className={"text-sm font-medium " + (isDark ? 'text-zinc-400' : 'text-gray-500')}>No vehicles available at the moment.</p>
        </div>
      )}
    </div>
  );
}

function CarCard({ car, active, accent, onClick, location, theme }) {
  const [isOpen, setIsOpen] = useState(false);
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);
  const [currentImgIndex, setCurrentImgIndex] = useState(0);
  
  const isDark = theme === 'dark';
  const accentText = readableAccent(accent, isDark);
  const accentFillText = onAccent(accent);
  const onWhiteAccent = readableAccent(accent, false, '#ffffff');
  const images = car.images || [car.image];
  const isRent = car.type === 'rent';

  const seoAlt = location ? car.name + ' in ' + location : car.name;

  return (
    <>
      {/* ─── MAIN CARD ─── */}
      <div
        onClick={() => setIsOpen(true)}
        className="w-full text-left rounded-2xl transition-all duration-500 group relative overflow-hidden flex flex-col hover:shadow-2xl hover:-translate-y-1 cursor-pointer"
        style={{ 
          backgroundColor: active ? accent + '15' : accent + '08',
          border: active ? '1px solid ' + accent + '30' : '1px solid ' + accent + '15',
        }}
        {...(active ? { boxShadow: "0 0 0 1px " + accent + "30, 0 8px 30px -8px " + accent + "20" } : {})}
      >
        {/* ─── IMAGE ─── */}
        <div className="relative w-full aspect-[16/9] overflow-hidden" style={{ backgroundColor: accent + '08' }}>
          {images.length > 0 ? (
            <img 
              src={images[currentImgIndex]} 
              alt={seoAlt} 
              className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-[1.05]" 
              loading="lazy"
              decoding="async"
              style={{ imageRendering: 'auto' }}
            />
          ) : (
            <div className={"w-full h-full flex items-center justify-center " + (isDark ? 'text-zinc-800' : 'text-gray-300')}>
              <svg className="w-12 h-12 opacity-20" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.5"><path strokeLinecap="round" strokeLinejoin="round" d="M8 17h.01M16 17h.01M3 11l1.5-5A2 2 0 016.4 4h11.2a2 2 0 011.9 2.5L21 17M3 11V9a4 4 0 014-4h.01M21 17v-2.4a4 4 0 00-3.6-3.96M14 6l-2 4h6" /></svg>
            </div>
          )}

          <div className="absolute top-4 left-4">
            <span className="px-3 py-1.5 bg-white/90 backdrop-blur-md text-[9px] font-bold tracking-[0.15em] uppercase rounded-full shadow-sm" style={{ color: onWhiteAccent }}>
              {isRent ? 'Rent' : 'Sale'}
            </span>
          </div>

          {active && (
            <div className="absolute top-4 right-4 w-7 h-7 rounded-full flex items-center justify-center shadow-sm z-10" style={{ backgroundColor: accent, color: accentFillText }}>
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
              </svg>
            </div>
          )}
        </div>

        {/* ─── CONTENT ─── */}
        <div className="p-5 sm:p-6 flex-1 flex flex-col">
          <h3 className={"text-base font-semibold tracking-tight line-clamp-1 mb-2 " + (isDark ? 'text-white' : 'text-gray-900')}>
            {car.name}
          </h3>

          <div className="flex items-center gap-2 mb-4">
            <span className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-medium" style={{ backgroundColor: accent + '08', border: '1px solid ' + accent + '15', color: accentText }}>
              <svg className="w-3.5 h-3.5 opacity-70" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.5"><path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" /></svg>
              {car.fuel}
            </span>
            <span className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-medium" style={{ backgroundColor: accent + '08', border: '1px solid ' + accent + '15', color: accentText }}>
              <svg className="w-3.5 h-3.5 opacity-70" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.5"><path strokeLinecap="round" strokeLinejoin="round" d="M9 3v2m6-2v2M9 19v2m6-2v2M5 9H3m2 6H3m18-6h-2m2 6h-2M7 19h10a2 2 0 002-2V7a2 2 0 00-2-2H7a2 2 0 00-2 2v10a2 2 0 002 2zM9 9h6" /></svg>
              {car.transmission}
            </span>
            <span className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-medium" style={{ backgroundColor: accent + '08', border: '1px solid ' + accent + '15', color: accentText }}>
              <svg className="w-3.5 h-3.5 opacity-60" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.5"><path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
              {car.mileage}
            </span>
          </div>

          <div className="mt-auto pt-4 flex items-end justify-between" style={{ borderTop: "1px solid " + accent + '15' }}>
            <div>
              <span className="text-[10px] font-medium uppercase tracking-wider block mb-0.5" style={{ color: accentText }}>
                {isRent ? 'Daily Rate' : 'Price'}
              </span>
              <span className="text-lg font-bold tracking-tight tabular-nums" style={{ color: accentText }}>
                {"\u20A6"}{isRent ? car.price.toLocaleString() : (car.price / 1000).toFixed(0) + "k"}
              </span>
            </div>

            <button
              onClick={(e) => { e.stopPropagation(); setIsOpen(true); }}
              className="flex-shrink-0 inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-[10px] font-bold tracking-[0.12em] uppercase transition-all duration-300 active:scale-[0.97]"
              style={{
                backgroundColor: active ? accent : 'transparent',
                color: active ? accentFillText : accentText,
                border: active ? '1px solid transparent' : "1px solid " + accent + "40",
              }}
            >
              {active ? (
                <span className="flex items-center gap-1.5">
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="3"><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" /></svg>
                  Selected
                </span>
              ) : (
                <span className="flex items-center gap-1.5">
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5"><path strokeLinecap="round" strokeLinejoin="round" d="M17 8l4 4m0 0l-4 4m4-4H3" /></svg>
                  View
                </span>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* ─── DETAIL MODAL ─── */}
      <DetailModal
        open={isOpen}
        onClose={() => setIsOpen(false)}
        theme={theme}
        accent={accent}
        images={images}
        imageIndex={currentImgIndex}
        onImageIndexChange={setCurrentImgIndex}
        onOpenLightbox={() => setIsLightboxOpen(true)}
        imageAlt={seoAlt}
        eyebrow={isRent ? 'Vehicle for rent' : 'Vehicle for sale'}
        title={car.name}
        badge={
          <span
            className="rounded-full bg-white/95 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.14em] shadow-sm"
            style={{ color: onWhiteAccent }}
          >
            {isRent ? 'For rent' : 'For sale'}
          </span>
        }
        footer={
          <>
            <div className="min-w-0 flex-1">
              <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-zinc-500">
                {isRent ? 'Daily rate' : 'Asking price'}
              </div>
              <div className="text-xl font-semibold tabular-nums sm:text-2xl" style={{ color: accentText }}>
                {"\u20A6"}{car.price.toLocaleString()}
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                onClick(car);
                setIsOpen(false);
              }}
              className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-full px-6 text-xs font-bold uppercase tracking-[0.12em] transition-all hover:brightness-110 active:scale-[0.98] sm:flex-none sm:min-w-[210px]"
              style={{ backgroundColor: accent, color: accentFillText }}
            >
              {isRent ? 'Proceed to book' : 'Book viewing'}
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M17 8l4 4m0 0l-4 4m4-4H3" />
              </svg>
            </button>
          </>
        }
      >
        <div className="space-y-5 sm:space-y-6">
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
            <span className="text-2xl font-semibold tracking-tight tabular-nums sm:text-3xl" style={{ color: accentText }}>
              {"\u20A6"}{car.price.toLocaleString()}
            </span>
            {isRent && <span className="text-sm font-medium text-zinc-500">/ day</span>}
          </div>

          {car.description && (
            <p className={`text-sm leading-relaxed ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
              {car.description}
            </p>
          )}

          <div className={`border-t pt-5 ${isDark ? 'border-white/10' : 'border-zinc-200/80'}`}>
            <p className="mb-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-zinc-500">
              Specifications
            </p>
            <div className="grid grid-cols-2 gap-3">
              {[
                { label: 'Mileage', value: car.mileage || 'Not specified' },
                { label: 'Transmission', value: car.transmission || 'Not specified' },
                { label: 'Fuel', value: car.fuel || 'Not specified' },
                ...(car.year ? [{ label: 'Year', value: car.year }] : []),
              ].map((spec) => (
                <div
                  key={spec.label}
                  className={`rounded-2xl border px-4 py-3.5 ${
                    isDark ? 'border-white/10 bg-white/[0.03]' : 'border-zinc-200 bg-zinc-50/70'
                  }`}
                >
                  <span className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-500">
                    {spec.label}
                  </span>
                  <span className={`mt-1 block text-base font-semibold tabular-nums ${isDark ? 'text-zinc-100' : 'text-zinc-900'}`}>
                    {spec.value}
                  </span>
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
        alt={seoAlt}
        eyebrow={isRent ? 'Vehicle for rent' : 'Vehicle for sale'}
        title={car.name}
        accent={accent}
      />
    </>
  );
}
