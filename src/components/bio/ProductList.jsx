import { useState } from 'react';
import { onAccent, readableAccent } from './siteUtils';
import DetailModal from '../ui/DetailModal';
import Lightbox from '../ui/Lightbox';

const colorHexMap = {
  'red': '#ef4444', 'blue': '#3b82f6', 'green': '#22c55e', 
  'black': '#000000', 'white': '#ffffff', 'yellow': '#eab308',
  'pink': '#ec4899', 'purple': '#a855f7', 'orange': '#f97316',
  'brown': '#92400e', 'gray': '#6b7280', 'grey': '#6b7280',
  'gold': '#d4af37', 'silver': '#c0c0c0', 'beige': '#f5f5dc',
  'navy': '#000080', 'coral': '#ff7f50', 'teal': '#14b8a6',
  'cream': '#fffdd0', 'ivory': '#fffff0', 'khaki': '#c3b091',
  'maroon': '#800000', 'olive': '#808000', 'tan': '#d2b48c',
  'turquoise': '#40e0d0', 'burgundy': '#800020',
  'multi': '#7c3aed', 'assorted': '#0ea5e9', 'mixed': '#f43f5e',
  'print': '#64748b', 'ankara': '#ea580c',
};

function resolveColor(colorStr, isDark) {
  if (!colorStr) return isDark ? '#333333' : '#cccccc';
  const lower = colorStr.toLowerCase().trim();
  if (lower.startsWith('#') && (lower.length === 4 || lower.length === 7)) return lower;
  if (colorHexMap[lower]) return colorHexMap[lower];
  return isDark ? '#444444' : '#aaaaaa'; 
}

export default function ProductList({ products, selectedProducts, onSelect, accent, label, location, theme }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-5 sm:gap-6 items-start">
      {products.map((p) => (
        <ProductCard
          key={p.id}
          product={p}
          active={selectedProducts.includes(p.id)}
          accent={accent}
          onClick={(id, size, color) => onSelect(id, size, color)}
          location={location}
          theme={theme}
        />
      ))}
    </div>
  );
}

function ProductCard({ product, active, accent, onClick, location, theme }) {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);
  const [cardImgIdx, setCardImgIdx] = useState(0);
  const [modalImgIdx, setModalImgIdx] = useState(0);
  const isDark = theme === 'dark';
  const accentText = readableAccent(accent, isDark);
  const accentFillText = onAccent(accent);
  
  const hasSizes = product.sizes && product.sizes.length > 0;
  const [selectedSize, setSelectedSize] = useState(hasSizes ? product.sizes[0] : null);
  
  const hasColors = product.colors && product.colors.length > 0;
  const [selectedColor, setSelectedColor] = useState(hasColors ? product.colors[0] : null);
  
  const allImages = product.images || (product.image ? [product.image] : []);

  const seoAlt = location ? product.name + ' in ' + location : product.name;

  const hasDiscount = product.discount_enabled && product.discount_price > 0;
  const originalPrice = product.price;
  const discountPrice = hasDiscount ? product.discount_price : originalPrice;
  const discountPercentage = hasDiscount ? Math.round(((originalPrice - discountPrice) / originalPrice) * 100) : 0;

  const nextCardImage = (e) => {
    e.stopPropagation();
    if (allImages.length > 1) setCardImgIdx((p) => (p + 1) % allImages.length);
  };

  const prevCardImage = (e) => {
    e.stopPropagation();
    if (allImages.length > 1) setCardImgIdx((p) => (p - 1 + allImages.length) % allImages.length);
  };

  const handleSizeClick = (size) => (e) => {
    e.stopPropagation();
    setSelectedSize(size);
  };

  const handleColorClick = (color) => (e) => {
    e.stopPropagation();
    setSelectedColor(color);
  };

  const handleAddClick = (e) => {
    e.stopPropagation();
    onClick(product.id, selectedSize, selectedColor);
  };

  const handleModalAdd = () => {
    onClick(product.id, selectedSize, selectedColor);
    setIsModalOpen(false);
  };

  const openModal = (e) => {
    e.stopPropagation();
    setModalImgIdx(cardImgIdx);
    setIsModalOpen(true);
  };

  const sizeButtonStyle = (size) => ({
    backgroundColor: selectedSize === size ? accent : accent + '08',
    color: selectedSize === size ? accentFillText : accentText,
    border: selectedSize === size ? '1px solid transparent' : '1px solid ' + accent + '15',
    padding: '0.3rem 0.65rem',
  });

  const colorButtonStyle = (color) => ({
    backgroundColor: resolveColor(color, isDark),
    boxShadow: selectedColor === color 
      ? "0 0 0 2px " + (isDark ? '#0a0a0a' : '#ffffff') + ", 0 0 0 4px " + accent 
      : "0 0 0 1px " + accent + '15',
    width: '22px',
    height: '22px',
    transform: selectedColor === color ? 'scale(1.1)' : 'scale(1)',
  });

  return (
    <>
      <div
        className="w-full text-left rounded-2xl transition-all duration-500 group relative overflow-hidden flex flex-col hover:shadow-2xl hover:-translate-y-1"
        style={{ 
          backgroundColor: active ? accent + '15' : accent + '08',
          border: active ? '1px solid ' + accent + '30' : '1px solid ' + accent + '15',
          ...(active ? { boxShadow: "0 0 0 1px " + accent + "30, 0 8px 30px -8px " + accent + "20" } : {}),
        }}
      >
        {active && (
          <div className="absolute left-0 top-0 bottom-0 w-1 z-10" style={{ backgroundColor: accent }} />
        )}

        {/* ─── IMAGE ─── */}
        <div 
          onClick={openModal}
          className="relative w-full aspect-[4/3] overflow-hidden cursor-pointer"
          style={{ backgroundColor: accent + '08' }}
        >
          {allImages.length > 0 ? (
            <img 
              src={allImages[cardImgIdx]} 
              alt={seoAlt} 
              className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-[1.05]" 
              loading="lazy"
              decoding="async"
              style={{ imageRendering: 'auto' }}
            />
          ) : (
            <div className={"w-full h-full flex items-center justify-center " + (isDark ? 'text-zinc-800' : 'text-gray-300')}>
              <svg className="w-12 h-12 opacity-20" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}><path strokeLinecap="round" strokeLinejoin="round" d="M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909M3.75 21h16.5A2.25 2.25 0 0022.5 18.75V5.25A2.25 2.25 0 0020.25 3H3.75A2.25 2.25 0 001.5 5.25v13.5A2.25 2.25 0 003.75 21z" /></svg>
            </div>
          )}

          {hasDiscount && (
            <div className="absolute top-4 left-4">
              <span className="px-3 py-1.5 bg-white/90 backdrop-blur-md text-[9px] font-bold tracking-[0.1em] uppercase rounded-full shadow-sm" style={{ color: '#dc2626' }}>
                -{discountPercentage}%
              </span>
            </div>
          )}

          {product.product_code && (
            <div className="absolute top-4 right-4 px-2.5 py-1 rounded-full bg-black/40 backdrop-blur-md border border-white/10 text-white text-[9px] font-mono pointer-events-none">
              {product.product_code}
            </div>
          )}

          {allImages.length > 1 && (
            <>
              <button 
                onClick={prevCardImage} 
                className="absolute left-3 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/40 backdrop-blur-sm text-white/80 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all duration-300 z-10 hover:bg-black/60"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2"><path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" /></svg>
              </button>
              <button 
                onClick={nextCardImage} 
                className="absolute right-3 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/40 backdrop-blur-sm text-white/80 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all duration-300 z-10 hover:bg-black/60"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2"><path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" /></svg>
              </button>
              
              <div className="absolute bottom-3 left-0 right-0 flex justify-center gap-1.5 z-10 pointer-events-none">
                {allImages.map((_, idx) => (
                  <div 
                    key={idx} 
                    className={"h-1 rounded-full transition-all duration-300 " + (idx === cardImgIdx ? 'w-6 bg-white/90' : 'w-1.5 bg-white/40')}
                  />
                ))}
              </div>
            </>
          )}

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
          {/* Row 1: Name (left) · Price (right) */}
          <div className="flex items-start justify-between gap-4 mb-4">
            <h3 className={"text-[15px] sm:text-base font-semibold tracking-tight line-clamp-2 leading-snug flex-1 min-w-0 " + (isDark ? 'text-white' : 'text-gray-900')}>
              {product.name}
            </h3>
            <div className="flex-shrink-0 text-right">
              <div className="text-lg font-bold tracking-tight tabular-nums" style={{ color: accentText }}>
                {"\u20A6"}{discountPrice.toLocaleString()}
              </div>
              {hasDiscount && (
                <div className="flex items-center justify-end gap-1.5 mt-0.5">
                  <span className={"text-[11px] line-through tabular-nums " + (isDark ? 'text-zinc-600' : 'text-gray-400')}>
                    {"\u20A6"}{originalPrice.toLocaleString()}
                  </span>
                  <span className="px-1.5 py-0.5 text-[8px] font-bold tracking-[0.08em] uppercase rounded-full" style={{ backgroundColor: '#dc262615', color: '#dc2626' }}>
                    -{discountPercentage}%
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Row 2: Sizes (left) · Colors (right) */}
          {(hasSizes || hasColors) && (
            <div className="flex items-start justify-between gap-4 mb-4">
              {hasSizes && (
                <div className="flex flex-wrap gap-2 flex-1 min-w-0">
                  {product.sizes.map((size) => (
                    <button
                      key={size}
                      onClick={handleSizeClick(size)}
                      className="rounded-lg text-[11px] font-semibold tracking-wide transition-all duration-200 cursor-pointer"
                      style={sizeButtonStyle(size)}
                    >
                      {size}
                    </button>
                  ))}
                </div>
              )}
              {hasColors && (
                <div className="flex flex-wrap gap-2.5 flex-shrink-0 justify-end">
                  {product.colors.map((color) => (
                    <button
                      key={color}
                      onClick={handleColorClick(color)}
                      title={color} 
                      className="rounded-full transition-all duration-200 cursor-pointer"
                      style={colorButtonStyle(color)}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Footer - Details (left) · Add (right) */}
          <div className="mt-auto pt-4 flex items-center justify-between" style={{ borderTop: "1px solid " + accent + '15' }}>
            <button
              onClick={openModal}
              className="flex items-center gap-1 py-2 px-1 cursor-pointer group/hint"
            >
              <span 
                className="text-[11px] font-medium tracking-wide transition-opacity duration-200 opacity-80 group-hover/hint:opacity-100"
                style={{ color: accentText }}
              >
                Details
              </span>
              <svg 
                className="w-3 h-3 transition-all duration-200 opacity-80 group-hover/hint:opacity-100 group-hover/hint:translate-x-0.5" 
                fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5"
                style={{ color: accentText }}
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
              </svg>
            </button>

            <button
              onClick={handleAddClick}
              className="flex-shrink-0 px-5 py-2.5 rounded-full text-[10px] font-bold tracking-[0.12em] uppercase transition-all duration-300 active:scale-[0.97] cursor-pointer"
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
                  Add
                </span>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* ─── DETAIL MODAL ─── */}
      <DetailModal
        open={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        theme={theme}
        accent={accent}
        images={allImages}
        imageIndex={modalImgIdx}
        onImageIndexChange={setModalImgIdx}
        onOpenLightbox={() => setIsLightboxOpen(true)}
        imageAlt={seoAlt}
        eyebrow={product.product_code || 'Product'}
        title={product.name}
        badge={
          hasDiscount ? (
            <span className="rounded-full bg-white/95 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-red-600 shadow-sm">
              -{discountPercentage}%
            </span>
          ) : null
        }
        footer={
          <>
            <div className="min-w-0 flex-1">
              <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-zinc-500">Total</div>
              <div className="text-xl font-semibold tabular-nums sm:text-2xl" style={{ color: accentText }}>
                {"\u20A6"}{discountPrice.toLocaleString()}
              </div>
            </div>
            <button
              type="button"
              onClick={handleModalAdd}
              className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-full px-6 text-xs font-bold uppercase tracking-[0.12em] transition-all hover:brightness-110 active:scale-[0.98] sm:flex-none sm:min-w-[210px]"
              style={{ backgroundColor: accent, color: accentFillText }}
            >
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
              </svg>
              Add to cart
            </button>
          </>
        }
      >
        <div className="space-y-5 sm:space-y-6">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span
              className="text-2xl font-semibold tracking-tight tabular-nums sm:text-3xl"
              style={{ color: accentText }}
            >
              {"\u20A6"}{discountPrice.toLocaleString()}
            </span>
            {hasDiscount && (
              <span className={`text-base tabular-nums line-through ${isDark ? 'text-zinc-500' : 'text-zinc-400'}`}>
                {"\u20A6"}{originalPrice.toLocaleString()}
              </span>
            )}
          </div>

          {(hasSizes || hasColors) && (
            <div className={`space-y-4 border-t pt-5 ${isDark ? 'border-white/10' : 'border-zinc-200/80'}`}>
              {hasSizes && (
                <div className="flex flex-wrap items-center gap-3">
                  <span className="w-12 text-[10px] font-semibold uppercase tracking-[0.16em] text-zinc-500">
                    Size
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {product.sizes.map((size) => {
                      const selected = selectedSize === size;
                      return (
                        <button
                          key={size}
                          type="button"
                          aria-pressed={selected}
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedSize(size);
                          }}
                          className="inline-flex min-w-[44px] items-center justify-center rounded-full border px-4 py-2 text-xs font-semibold transition-colors"
                          style={
                            selected
                              ? { backgroundColor: accent, borderColor: accent, color: accentFillText }
                              : {
                                  borderColor: isDark ? 'rgba(255,255,255,0.14)' : '#e4e4e7',
                                  color: isDark ? '#d4d4d8' : '#3f3f46',
                                }
                          }
                        >
                          {size}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
              {hasColors && (
                <div className="flex flex-wrap items-center gap-3">
                  <span className="w-12 text-[10px] font-semibold uppercase tracking-[0.16em] text-zinc-500">
                    Color
                  </span>
                  <div className="flex flex-wrap items-center gap-3">
                    {product.colors.map((color) => {
                      const selected = selectedColor === color;
                      return (
                        <button
                          key={color}
                          type="button"
                          title={color}
                          aria-label={`Color: ${color}`}
                          aria-pressed={selected}
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedColor(color);
                          }}
                          className="h-8 w-8 rounded-full transition-transform hover:scale-105"
                          style={{
                            backgroundColor: resolveColor(color, isDark),
                            boxShadow: selected
                              ? `0 0 0 2px ${isDark ? '#18181b' : '#ffffff'}, 0 0 0 4px ${accent}`
                              : `0 0 0 1px ${isDark ? 'rgba(255,255,255,0.18)' : 'rgba(24,24,27,0.14)'}`,
                          }}
                        />
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {product.description && (
            <div className={`border-t pt-5 ${isDark ? 'border-white/10' : 'border-zinc-200/80'}`}>
              <p className={`text-sm leading-relaxed ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                {product.description}
              </p>
            </div>
          )}
        </div>
      </DetailModal>

      <Lightbox
        open={isLightboxOpen}
        onClose={() => setIsLightboxOpen(false)}
        images={allImages}
        index={modalImgIdx}
        onIndexChange={setModalImgIdx}
        alt={seoAlt}
        eyebrow={product.product_code || 'Product'}
        title={product.name}
        accent={accent}
      />
    </>
  );
}
