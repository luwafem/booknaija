import { useState } from 'react';
import { onAccent, readableAccent } from './siteUtils';
import DetailModal from '../ui/DetailModal';
import Lightbox from '../ui/Lightbox';

// Keep in sync with MAX_QUANTITY in netlify/functions/_utils/catalog-pricing.cjs.
const MAX_QTY = 99;

export default function FoodList({ food, selectedFood, foodVariants, onSelect, accent, location, theme }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-5 sm:gap-6 items-start">
      {food.map((item) => (
        <FoodCard
          key={item.id}
          item={item}
          active={selectedFood.includes(item.id)}
          accent={accent}
          existingVariant={foodVariants[item.id] || null}
          onAdd={(variant) => onSelect(item.id, variant)}
          location={location}
          theme={theme}
        />
      ))}
    </div>
  );
}

function FoodCard({ item, active, accent, existingVariant, onAdd, location, theme }) {
  const [isOpen, setIsOpen] = useState(false);
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);
  const isDark = theme === 'dark';
  const accentText = readableAccent(accent, isDark);
  const accentFillText = onAccent(accent);
  
  const [tempQuantity, setTempQuantity] = useState(() =>
    Math.min(MAX_QTY, Math.max(1, Math.floor(Number(existingVariant?.quantity) || 1)))
  );
  const [tempAddons, setTempAddons] = useState(existingVariant?.addons || {});

  const seoAlt = location ? item.name + ' in ' + location : item.name;

  const calculatePrice = () => {
    let total = item.price;
    Object.values(tempAddons).forEach((selections) => {
      if (Array.isArray(selections)) {
        selections.forEach((opt) => total += (opt.price || 0));
      } else if (selections && selections.price) {
        total += selections.price;
      }
    });
    return total * tempQuantity;
  };

  const handleAddonChange = (groupId, option, type) => {
    setTempAddons((prev) => {
      const current = prev[groupId];
      if (type === 'single') {
        return { ...prev, [groupId]: option };
      } else {
        if (!current) return { ...prev, [groupId]: [option] };
        const exists = current.find((o) => o.name === option.name);
        if (exists) {
          return { ...prev, [groupId]: current.filter((o) => o.name !== option.name) };
        } else {
          return { ...prev, [groupId]: [...current, option] };
        }
      }
    });
  };

  const handleSubmit = () => {
    onAdd({
      quantity: tempQuantity,
      addons: tempAddons,
      finalPrice: calculatePrice()
    });
    setIsOpen(false);
  };

  return (
    <>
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
        <div className="relative w-full aspect-[4/3] overflow-hidden" style={{ backgroundColor: accent + '08' }}>
          <img 
            src={item.image} 
            alt={seoAlt} 
            className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-[1.05]" 
            loading="lazy"
            decoding="async"
            style={{ imageRendering: 'auto' }}
          />
          {active && (
            <div className="absolute top-4 right-4 w-7 h-7 rounded-full flex items-center justify-center shadow-sm z-10" style={{ backgroundColor: accent, color: accentFillText }}>
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
              </svg>
            </div>
          )}

          {existingVariant && !active && (
            <div className="absolute top-4 right-4 px-2.5 py-1 rounded-full text-[10px] font-bold shadow-sm border" style={{ backgroundColor: accent, color: accentFillText, borderColor: accent }}>
              {existingVariant.quantity}x
            </div>
          )}
        </div>

        {/* ─── CONTENT ─── */}
        <div className="p-5 sm:p-6 flex-1 flex flex-col">
          <h3 className={"text-base font-semibold tracking-tight line-clamp-2 mb-2 " + (isDark ? 'text-white' : 'text-gray-900')}>
            {item.name}
          </h3>

          {item.description && (
            <p className={"text-sm leading-relaxed line-clamp-2 mb-4 " + (isDark ? 'text-zinc-400' : 'text-gray-500')}>
              {item.description}
            </p>
          )}

          <div className="mt-auto pt-4 flex items-end justify-between" style={{ borderTop: "1px solid " + accent + '15' }}>
            <span className="text-lg font-bold tracking-tight tabular-nums" style={{ color: accentText }}>
              {"\u20A6"}{item.price.toLocaleString()}
            </span>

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
                  Added
                </span>
              ) : (
                <span className="flex items-center gap-1.5">
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5"><path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" /></svg>
                  Customize
                </span>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* ─── CUSTOMIZE MODAL ─── */}
      <DetailModal
        open={isOpen}
        onClose={() => setIsOpen(false)}
        theme={theme}
        accent={accent}
        images={item.image ? [item.image] : []}
        onOpenLightbox={() => setIsLightboxOpen(true)}
        imageAlt={seoAlt}
        eyebrow="Menu item"
        title={item.name}
        footer={
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between gap-4">
              <div
                className={`inline-flex items-center rounded-full border p-1 ${
                  isDark ? 'border-white/10 bg-white/[0.03]' : 'border-zinc-200 bg-zinc-50'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setTempQuantity(Math.max(1, tempQuantity - 1))}
                  disabled={tempQuantity <= 1}
                  aria-label="Decrease quantity"
                  className={`flex h-9 w-9 items-center justify-center rounded-full transition-colors disabled:opacity-40 ${
                    isDark ? 'text-zinc-300 hover:bg-white/10' : 'text-zinc-700 hover:bg-white'
                  }`}
                >
                  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M20 12H4" />
                  </svg>
                </button>
                <span
                  className={`w-8 text-center text-sm font-semibold tabular-nums ${
                    isDark ? 'text-white' : 'text-zinc-900'
                  }`}
                  aria-live="polite"
                >
                  {tempQuantity}
                </span>
                <button
                  type="button"
                  onClick={() => setTempQuantity(Math.min(MAX_QTY, tempQuantity + 1))}
                  disabled={tempQuantity >= MAX_QTY}
                  aria-label="Increase quantity"
                  className={`flex h-9 w-9 items-center justify-center rounded-full transition-colors disabled:opacity-40 ${
                    isDark ? 'text-zinc-300 hover:bg-white/10' : 'text-zinc-700 hover:bg-white'
                  }`}
                >
                  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
                  </svg>
                </button>
              </div>

              <div className="text-right">
                <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-zinc-500">Total</div>
                <div className="text-2xl font-semibold tabular-nums" style={{ color: accentText }}>
                  {"\u20A6"}{calculatePrice().toLocaleString()}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleSubmit}
              className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full px-6 text-xs font-bold uppercase tracking-[0.12em] transition-all hover:brightness-110 active:scale-[0.98]"
              style={{ backgroundColor: accent, color: accentFillText }}
            >
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
              </svg>
              Add to order
            </button>
          </div>
        }
      >
        <div className="space-y-5 sm:space-y-6">
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
            <span className="text-xs font-medium text-zinc-500">Starts at</span>
            <span className="text-2xl font-semibold tracking-tight tabular-nums sm:text-3xl" style={{ color: accentText }}>
              {"\u20A6"}{item.price.toLocaleString()}
            </span>
          </div>

          {item.description && (
            <p className={`text-sm leading-relaxed ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
              {item.description}
            </p>
          )}

          {item.addons && item.addons.map((group) => (
            <div key={group.id} className={`border-t pt-5 ${isDark ? 'border-white/10' : 'border-zinc-200/80'}`}>
              <div className="mb-3 flex items-center justify-between gap-3">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-zinc-500">{group.label}</p>
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] ${
                    group.type === 'single'
                      ? isDark
                        ? 'border-white/15 text-zinc-300'
                        : 'border-zinc-300 text-zinc-600'
                      : isDark
                        ? 'border-white/10 text-zinc-500'
                        : 'border-zinc-200 text-zinc-400'
                  }`}
                >
                  {group.type === 'single' ? 'Required' : 'Optional'}
                </span>
              </div>

              <div className="space-y-2">
                {group.options.map((opt) => {
                  const selected = group.type === 'single'
                    ? tempAddons[group.id]?.name === opt.name
                    : tempAddons[group.id]?.some((o) => o.name === opt.name);

                  return (
                    <button
                      key={opt.name}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => handleAddonChange(group.id, opt, group.type)}
                      className={`flex w-full items-center justify-between gap-4 rounded-2xl border px-4 py-3 text-left transition-colors ${
                        selected
                          ? isDark
                            ? 'border-white/20 bg-white/[0.06]'
                            : 'border-zinc-300 bg-zinc-50'
                          : isDark
                            ? 'border-white/10 hover:border-white/20 hover:bg-white/[0.03]'
                            : 'border-zinc-200 hover:border-zinc-300 hover:bg-zinc-50/60'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-3">
                        <span
                          className={`flex h-5 w-5 shrink-0 items-center justify-center border transition-colors ${
                            group.type === 'single' ? 'rounded-full' : 'rounded-md'
                          }`}
                          style={
                            selected
                              ? { backgroundColor: accent, borderColor: accent, color: accentFillText }
                              : { borderColor: isDark ? 'rgba(255,255,255,0.22)' : '#d4d4d8' }
                          }
                        >
                          {selected && (
                            <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="3">
                              <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                            </svg>
                          )}
                        </span>
                        <span className={`truncate text-sm font-medium ${isDark ? 'text-zinc-100' : 'text-zinc-900'}`}>
                          {opt.name}
                        </span>
                      </span>
                      {opt.price > 0 && (
                        <span className={`shrink-0 text-sm tabular-nums ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>
                          +{"\u20A6"}{opt.price.toLocaleString()}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </DetailModal>

      <Lightbox
        open={isLightboxOpen}
        onClose={() => setIsLightboxOpen(false)}
        images={item.image ? [item.image] : []}
        index={0}
        alt={seoAlt}
        eyebrow="Menu item"
        title={item.name}
        accent={accent}
      />
    </>
  );
}
