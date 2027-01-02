import { useState } from 'react';
import { readableAccent } from './siteUtils';
import Lightbox from '../ui/Lightbox';

// ─── HELPER: Optimize Cloudinary image ───
function getOptimizedUrl(url, width = 800) {
  if (!url) return url;
  if (url.includes('cloudinary.com')) {
    // Replace /upload/ with /upload/w_{width},q_auto,f_auto/
    return url.replace('/upload/', `/upload/w_${width},q_auto,f_auto/`);
  }
  // For non-Cloudinary, just return as-is
  return url;
}

export default function Gallery({ gallery, accent, location, theme }) {
  const [lightbox, setLightbox] = useState({ isOpen: false, groupIdx: 0, imgIdx: 0 });
  const isDark = theme === 'dark';
  const accentText = readableAccent(accent, isDark);
  const hasGallery = Array.isArray(gallery) && gallery.length > 0;
  const groups = !hasGallery
    ? []
    : typeof gallery[0] === 'string'
      ? [{ group: 'Gallery', images: gallery }]
      : gallery;

  if (!hasGallery) return null;

  const activeGroup = groups[lightbox.groupIdx] || { group: 'Gallery', images: [] };
  const activeImages = activeGroup.images || [];

  function openLightbox(gIdx, iIdx) {
    setLightbox({ isOpen: true, groupIdx: gIdx, imgIdx: iIdx });
  }

  function closeLightbox() {
    setLightbox((prev) => ({ ...prev, isOpen: false }));
  }

  function setLightboxImage(idx) {
    setLightbox((prev) => ({ ...prev, imgIdx: idx }));
  }

  return (
    <>
      <div className="space-y-6 xl:space-y-8">
        {groups.map((g, gIdx) => (
          <div key={gIdx}>
            {groups.length > 1 && (
              <h3
                className="text-[10px] font-bold tracking-[0.2em] uppercase mb-3 xl:mb-4"
                style={{ color: accentText }}
              >
                {g.group}
              </h3>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-3 2xl:grid-cols-4 gap-2 sm:gap-3 xl:gap-3 2xl:gap-4">
              {g.images.map((img, iIdx) => (
                <button
                  key={iIdx}
                  type="button"
                  onClick={() => openLightbox(gIdx, iIdx)}
                  className="group relative aspect-[3/4] rounded-2xl overflow-hidden transition-all duration-500"
                  style={{
                    boxShadow: `0 0 0 1px ${accent + '15'}`,
                  }}
                >
                  <img
                    src={getOptimizedUrl(img, 600)}
                    alt={location ? `${g.group} in ${location}` : `${g.group} ${iIdx + 1}`}
                    className="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-105"
                    loading="lazy"
                    decoding="async"
                  />

                  {/* Hover overlay */}
                  <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-colors duration-500" />

                  {/* Zoom icon on hover */}
                  <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-500">
                    <div
                      className="w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center backdrop-blur-md"
                      style={{ backgroundColor: 'rgba(255,255,255,0.15)' }}
                    >
                      <svg className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0zM10 7v3m0 0v3m0-3h3m-3 0H7" />
                      </svg>
                    </div>
                  </div>

                  {/* Subtle accent border on hover */}
                  <div
                    className="absolute inset-0 rounded-2xl transition-opacity duration-500 opacity-0 group-hover:opacity-100 pointer-events-none"
                    style={{ boxShadow: `inset 0 0 0 1px ${accent}40` }}
                  />
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>

      <Lightbox
        open={lightbox.isOpen}
        onClose={closeLightbox}
        images={activeImages}
        index={lightbox.imgIdx}
        onIndexChange={setLightboxImage}
        alt={location ? `${activeGroup.group} in ${location}` : 'Gallery full view'}
        eyebrow={location || 'Photo gallery'}
        title={activeGroup.group}
        accent={accent}
        getSrc={getOptimizedUrl}
      />
    </>
  );
}
