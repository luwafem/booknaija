import { useState, useEffect, useRef } from 'react';
import Modal from './ui/Modal';
import { onAccent, readableAccent } from './bio/siteUtils';

const LEAFLET_CSS = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
const LEAFLET_JS = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';

function isHexColor(value) {
  return typeof value === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(value.trim());
}

export default function LocationPicker({ initialQuery, onSave, onClose, accent = '#c8a97e' }) {
  const [lat, setLat] = useState(null);
  const [lng, setLng] = useState(null);
  const [address, setAddress] = useState(initialQuery || 'Search or drag the pin to your exact location');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsAllowed, setGpsAllowed] = useState(() => typeof navigator !== 'undefined' && !!navigator.geolocation);
  const [geoError, setGeoError] = useState('');

  const mapRef = useRef(null);
  const markerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const timeoutRef = useRef(null);
  const searchTimeoutRef = useRef(null);

  const accentFillText = onAccent(accent);
  const accentText = readableAccent(accent, true);
  const safeAccent = isHexColor(accent) ? accent.trim() : '#c8a97e';

  useEffect(function () {
    if (navigator.permissions && navigator.permissions.query) {
      navigator.permissions.query({ name: 'geolocation' }).catch(function () {
        setGpsAllowed(false);
      });
    }
    return function () {
      clearTimeout(searchTimeoutRef.current);
    };
  }, []);

  useEffect(function () {
    const mapNode = mapRef.current;
    if (!document.getElementById('leaflet-css')) {
      var link = document.createElement('link');
      link.rel = 'stylesheet';
      link.id = 'leaflet-css';
      link.href = LEAFLET_CSS;
      document.head.appendChild(link);
    }

    if (!document.getElementById('leaflet-custom-css')) {
      var style = document.createElement('style');
      style.id = 'leaflet-custom-css';
      style.textContent =
        '.custom-map-marker { background: transparent !important; border: none !important; }' +
        '.leaflet-container { font-family: inherit; background: #18181b; }' +
        '.leaflet-control-attribution { display: none; }';
      document.head.appendChild(style);
    }

    if (!document.getElementById('leaflet-js')) {
      var script = document.createElement('script');
      script.id = 'leaflet-js';
      script.src = LEAFLET_JS;
      script.async = true;
      document.head.appendChild(script);
    }

    let cancelled = false;
    var attempts = 0;

    function tryInit() {
      if (cancelled) return;
      attempts += 1;
      if (window.L) {
        clearTimeout(timeoutRef.current);
        if (mapInstanceRef.current) return;

        if (initialQuery) {
          fetch(
            'https://nominatim.openstreetmap.org/search?format=json&q=' +
              encodeURIComponent(initialQuery) +
              '&limit=1&addressdetails=1&countrycodes=ng'
          )
            .then(function (r) {
              return r.json();
            })
            .then(function (data) {
              if (cancelled || mapInstanceRef.current) return;
              if (data && data.length > 0) {
                initMap(parseFloat(data[0].lat), parseFloat(data[0].lon));
                setAddress(data[0].display_name);
                setLat(parseFloat(data[0].lat));
                setLng(parseFloat(data[0].lon));
              } else {
                initMap(6.5244, 3.3792);
                setAddress('Search or drag the pin to your exact location');
              }
              setLoading(false);
            })
            .catch(function () {
              if (cancelled || mapInstanceRef.current) return;
              initMap(6.5244, 3.3792);
              setAddress('Search or drag the pin to your exact location');
              setLoading(false);
            });
        } else {
          initMap(6.5244, 3.3792);
          setAddress('Search or drag the pin to your exact location');
          setLoading(false);
        }
        return;
      }
      if (attempts > 50) {
        setError('Map library failed to load.');
        setLoading(false);
        return;
      }
      setTimeout(tryInit, 100);
    }

    timeoutRef.current = setTimeout(function () {
      if (!mapInstanceRef.current) {
        setError('Map loading timed out.');
        setLoading(false);
      }
    }, 10000);

    setTimeout(tryInit, 150);

    return function () {
      cancelled = true;
      clearTimeout(timeoutRef.current);
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
        markerRef.current = null;
      }
      if (mapNode) delete mapNode._leaflet_id;
    };
  }, [initialQuery]); // eslint-disable-line react-hooks/exhaustive-deps

  function initMap(startLat, startLng) {
    if (!mapRef.current || mapInstanceRef.current || !window.L) return;
    var L = window.L;

    var map = L.map(mapRef.current, {
      zoomControl: false,
      attributionControl: false,
    }).setView([startLat, startLng], 16);

    L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}@2x.png', {
      maxZoom: 19,
      subdomains: 'abcd',
    }).addTo(map);

    var customIcon = L.divIcon({
      html: `<svg width="34" height="46" viewBox="0 0 34 46" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path d="M17 1C8.716 1 2 7.716 2 16c0 11.5 15 29 15 29s15-17.5 15-29C32 7.716 25.284 1 17 1Z" fill="${safeAccent}" stroke="#ffffff" stroke-width="2"/>
              <circle cx="17" cy="16" r="5.5" fill="${onAccent(safeAccent)}"/>
            </svg>`,
      className: 'custom-map-marker',
      iconSize: [34, 46],
      iconAnchor: [17, 45],
      popupAnchor: [0, -40],
    });

    var marker = L.marker([startLat, startLng], { draggable: true, icon: customIcon }).addTo(map);

    marker.on('dragend', function (e) {
      var pos = e.target.getLatLng();
      setLat(pos.lat);
      setLng(pos.lng);
      setAddress('Fetching address...');
      fetch('https://nominatim.openstreetmap.org/reverse?format=json&lat=' + pos.lat + '&lon=' + pos.lng + '&addressdetails=1')
        .then(function (r) {
          return r.json();
        })
        .then(function (data) {
          setAddress(data && data.display_name ? data.display_name : pos.lat.toFixed(4) + ', ' + pos.lng.toFixed(4));
        })
        .catch(function () {
          setAddress(pos.lat.toFixed(4) + ', ' + pos.lng.toFixed(4));
        });
    });

    markerRef.current = marker;
    mapInstanceRef.current = map;
    setTimeout(function () {
      map.invalidateSize();
    }, 200);
  }

  // Universal formatter for both Photon and Nominatim results
  function formatAddress(props) {
    var parts = [];
    if (props.name && props.name !== props.city) parts.push(props.name);
    if (props.street) parts.push(props.street);
    if (props.city || props.town || props.village) parts.push(props.city || props.town || props.village);
    if (props.state) parts.push(props.state);
    return parts.join(', ') || 'Unknown Location';
  }

  function runSearch(queryOverride) {
    var query = typeof queryOverride === 'string' ? queryOverride.trim() : searchQuery.trim();
    if (query.length < 2) return;
    setSearchResults([]);
    clearTimeout(searchTimeoutRef.current);
    setGeoError('');

    // Try Photon first. If it finds nothing, fall back to Nominatim restricted to Nigeria.
    fetch('https://photon.komoot.io/api/?q=' + encodeURIComponent(query) + '&limit=5&lat=6.5244&lon=3.3792')
      .then(function (r) {
        return r.json();
      })
      .then(function (data) {
        if (data && data.features && data.features.length > 0) {
          setSearchResults(data.features);
        } else {
          return fetch(
            'https://nominatim.openstreetmap.org/search?format=json&q=' +
              encodeURIComponent(query) +
              '&limit=10&addressdetails=1&countrycodes=ng'
          )
            .then(function (r) {
              return r.json();
            })
            .then(function (nData) {
              if (nData && nData.length > 0) {
                var converted = nData.map(function (item) {
                  return {
                    properties: {
                      name:
                        item.address && (item.address.road || item.address.suburb || item.address.neighbourhood)
                          ? item.address.road || item.address.suburb || item.address.neighbourhood
                          : item.display_name.split(',')[0],
                      street: item.address ? item.address.road || item.address.pedestrian : null,
                      city: item.address ? item.address.city || item.address.town || item.address.village : null,
                      state: item.address ? item.address.state : null,
                      type: item.type || 'place',
                      osm_id: item.place_id,
                    },
                    geometry: {
                      type: 'Point',
                      coordinates: [parseFloat(item.lon), parseFloat(item.lat)],
                    },
                  };
                });
                setSearchResults(converted);
              } else {
                setSearchResults([]);
              }
            });
        }
      })
      .catch(function () {
        setSearchResults([]);
      });
  }

  function handleSearchChange(e) {
    var val = e.target.value;
    setSearchQuery(val);
    setSearchResults([]);
    clearTimeout(searchTimeoutRef.current);

    if (val.trim().length < 2) return;

    searchTimeoutRef.current = setTimeout(function () {
      runSearch(val);
    }, 300);
  }

  function selectSearchResult(result) {
    setSearchResults([]);
    var props = result.properties || {};
    var displayName = formatAddress(props);
    setSearchQuery(props.name || displayName.split(',').slice(0, 2).join(',').trim());

    var newLng = parseFloat(result.geometry.coordinates[0]);
    var newLat = parseFloat(result.geometry.coordinates[1]);

    setLat(newLat);
    setLng(newLng);
    setAddress(displayName);

    if (mapInstanceRef.current && markerRef.current) {
      mapInstanceRef.current.setView([newLat, newLng], 18);
      markerRef.current.setLatLng([newLat, newLng]);
    }
  }

  function handleGps() {
    if (!navigator.geolocation) {
      setGeoError('Location is not available in this browser. Search for your address instead.');
      return;
    }

    setGeoError('');
    setGpsLoading(true);
    setSearchResults([]);

    navigator.geolocation.getCurrentPosition(
      function (pos) {
        var newLat = pos.coords.latitude;
        var newLng = pos.coords.longitude;

        setLat(newLat);
        setLng(newLng);
        setAddress('Fetching exact address...');
        setSearchQuery('Current location');

        if (mapInstanceRef.current && markerRef.current) {
          mapInstanceRef.current.setView([newLat, newLng], 18);
          markerRef.current.setLatLng([newLat, newLng]);
        }

        fetch('https://nominatim.openstreetmap.org/reverse?format=json&lat=' + newLat + '&lon=' + newLng + '&addressdetails=1')
          .then(function (r) {
            return r.json();
          })
          .then(function (data) {
            if (data && data.display_name) {
              setAddress(data.display_name);
              setSearchQuery(data.display_name.split(',').slice(0, 2).join(',').trim());
            } else {
              setAddress(newLat.toFixed(6) + ', ' + newLng.toFixed(6));
            }
            setGpsLoading(false);
          })
          .catch(function () {
            setAddress(newLat.toFixed(6) + ', ' + newLng.toFixed(6));
            setGpsLoading(false);
          });
      },
      function (err) {
        setGpsLoading(false);
        setGpsAllowed(false);
        var message = (err && err.message ? err.message : '').toLowerCase();
        if (message.includes('permissions policy') || message.includes('disabled in this document')) {
          setGeoError('');
        } else if (err && err.code === 1) {
          setGeoError('Location permission denied. Allow access in browser settings or search below.');
        } else {
          setGeoError('Could not get your location. Check device settings or search below.');
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  }

  function handleSave() {
    if (lat && lng) {
      var cleanAddress = address.split(',').slice(0, 4).join(',').trim();
      onSave({ lat: lat, lng: lng, address: cleanAddress });
      if (onClose) onClose();
    }
  }

  function handleRetry() {
    setError(null);
    setLoading(true);
    mapInstanceRef.current = null;
    if (mapRef.current) delete mapRef.current._leaflet_id;

    var js = document.getElementById('leaflet-js');
    if (js) js.remove();

    var script = document.createElement('script');
    script.id = 'leaflet-js';
    script.src = LEAFLET_JS;
    script.async = true;
    document.head.appendChild(script);

    var attempts = 0;
    function tryInit() {
      attempts += 1;
      if (window.L) {
        initMap(lat || 6.5244, lng || 3.3792);
        setLoading(false);
        return;
      }
      if (attempts > 50) {
        setError('Map library failed to load.');
        setLoading(false);
        return;
      }
      setTimeout(tryInit, 100);
    }
    setTimeout(tryInit, 200);
  }

  return (
    <Modal
      open
      onClose={onClose}
      theme="dark"
      size="2xl"
      accent={accent}
      eyebrow="Business location"
      title="Pin your exact location"
      description="Search for your address or drag the pin to your doorway."
      bodyClassName="p-0"
      footer={
        <div className="space-y-3">
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3">
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-zinc-500">
              Selected address
            </p>
            <p className="mt-1 line-clamp-2 text-sm leading-snug text-zinc-200">{address}</p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-11 flex-1 items-center justify-center rounded-full border border-white/10 bg-white/[0.03] text-sm font-semibold text-zinc-300 transition-colors hover:bg-white/[0.08]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={!lat || !lng || !!error}
              className="inline-flex h-11 flex-1 items-center justify-center rounded-full text-sm font-semibold transition-all hover:brightness-110 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40"
              style={{ backgroundColor: accent, color: accentFillText }}
            >
              Confirm pin
            </button>
          </div>
        </div>
      }
    >
      <div className="relative h-[min(54dvh,430px)] min-h-[270px] w-full overflow-hidden bg-zinc-800">
        <div ref={mapRef} className="absolute inset-0 z-0" />

        {loading && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-zinc-900">
            <div
              className="h-8 w-8 animate-spin rounded-full border-2 border-white/10"
              style={{ borderTopColor: accent }}
            />
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-zinc-400">
              Loading map
            </p>
          </div>
        )}

        {error && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-zinc-900 p-6 text-center">
            <div className="flex h-11 w-11 items-center justify-center rounded-full border border-red-500/25 bg-red-500/10 text-red-300">
              <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z"
                />
              </svg>
            </div>
            <p className="text-sm text-zinc-300">{error}</p>
            <button
              type="button"
              onClick={handleRetry}
              className="inline-flex h-10 items-center justify-center rounded-full border border-white/10 bg-white/[0.06] px-5 text-xs font-semibold text-white transition-colors hover:bg-white/10"
            >
              Try again
            </button>
          </div>
        )}

        {!loading && !error && (
          <div className="absolute left-3 right-3 top-3 z-20">
            <div className="flex items-center gap-2 rounded-2xl border border-white/10 bg-zinc-900/95 p-1.5 shadow-xl shadow-black/30 backdrop-blur">
              <div className="relative min-w-0 flex-1">
                <svg
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                  />
                </svg>
                <input
                  type="text"
                  value={searchQuery}
                  onChange={handleSearchChange}
                  onKeyDown={function (e) {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      runSearch();
                    }
                  }}
                  placeholder="Search address, estate or landmark"
                  aria-label="Search for a location"
                  className="h-10 w-full rounded-xl bg-transparent pl-9 pr-3 text-sm text-white placeholder:text-zinc-500"
                />
              </div>

              <button
                type="button"
                onClick={function () {
                  runSearch();
                }}
                aria-label="Search"
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-all hover:brightness-110 active:scale-95"
                style={{ backgroundColor: accent, color: accentFillText }}
              >
                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                  />
                </svg>
              </button>

              {gpsAllowed && (
                <button
                  type="button"
                  onClick={handleGps}
                  disabled={gpsLoading}
                  aria-label="Use my current location"
                  title="Use my current location"
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-zinc-300 transition-colors hover:bg-white/10 hover:text-white disabled:opacity-50"
                >
                  {gpsLoading ? (
                    <span
                      className="h-4 w-4 animate-spin rounded-full border-2 border-white/20"
                      style={{ borderTopColor: accent }}
                    />
                  ) : (
                    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M12 8c-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4-1.79-4-4-4zm8.94 3A8.994 8.994 0 0013 3.06V1h-2v2.06A8.994 8.994 0 003.06 11H1v2h2.06A8.994 8.994 0 0011 20.94V23h2v-2.06A8.994 8.994 0 0020.94 13H23v-2h-2.06zM12 19c-3.87 0-7-3.13-7-7s3.13-7 7-7 7 3.13 7 7-3.13 7-7 7z"
                      />
                    </svg>
                  )}
                </button>
              )}
            </div>

            {geoError && (
              <p
                role="alert"
                className="mt-2 rounded-xl border border-red-500/25 bg-red-950/90 px-3 py-2 text-xs text-red-200 shadow-lg"
              >
                {geoError}
              </p>
            )}

            {searchResults.length > 0 && (
              <div className="mt-2 overflow-hidden rounded-2xl border border-white/10 bg-zinc-900/95 shadow-xl shadow-black/30 backdrop-blur">
                <div className="max-h-52 overflow-y-auto p-1.5">
                  {searchResults.map(function (r, index) {
                    var props = r.properties || {};
                    var addr = formatAddress(props);
                    return (
                      <button
                        key={props.osm_id || addr + '-' + index}
                        type="button"
                        onClick={function () {
                          selectSearchResult(r);
                        }}
                        className="flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-white/[0.06]"
                      >
                        <svg
                          className="mt-0.5 h-4 w-4 shrink-0"
                          style={{ color: accentText }}
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                          strokeWidth={2}
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z"
                          />
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="M15 11a3 3 0 11-6 0 3 3 0 016 0z"
                          />
                        </svg>
                        <span className="min-w-0 flex-1">
                          <span className="block line-clamp-2 text-sm font-medium leading-snug text-zinc-100">
                            {addr}
                          </span>
                          <span className="mt-0.5 block text-[11px] capitalize text-zinc-500">
                            {(props.type || 'place').replace(/_/g, ' ')}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}
