// src/components/signup/StepBusinessInfo.jsx
import LocationFields from '../ui/LocationFields';

const DEFAULT_BUSINESS_TYPES = [
  'Lash Artist',
  'Cleaner',
  'Tutor',
  'Hair Stylist',
  'Makeup Artist',
  'Nail Technician',
  'Skin Care / Facialist',
  'Fashion / Boutique',
  'Restaurant / Food',
  'Auto Dealer / Rental',
  'Real Estate',
  'Shortlet / Airbnb',
  'Other',
];

export default function StepBusinessInfo({
  formValues,
  handleChange,
  setField,
  currentTypeFeatures,
  inputBase,
  selectBase,
  labelBase,
  businessTypeOptions = DEFAULT_BUSINESS_TYPES, // 👈 new prop with fallback
}) {
  const ChevronDown = () => (
    <div className="absolute inset-y-0 right-0 flex items-center px-3 pointer-events-none text-zinc-400">
      <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
      </svg>
    </div>
  );

  return (
    <div className="space-y-4">
      <div>
        <label className={labelBase}>Business name *</label>
        <input
          required
          name="business_name"
          value={formValues.business_name}
          onChange={handleChange}
          placeholder="e.g. Braid Gallery"
          className={inputBase}
        />
      </div>
      <div>
        <label className={labelBase}>Email address *</label>
        <input
          required
          type="email"
          name="email"
          value={formValues.email}
          onChange={handleChange}
          placeholder="you@example.com"
          className={inputBase}
        />
      </div>
      <div>
        <label className={labelBase}>Phone number *</label>
        <input
          required
          name="phone"
          value={formValues.phone}
          onChange={handleChange}
          placeholder="0801 234 5678"
          className={inputBase}
        />
      </div>
      <div>
        <label className={labelBase}>Business type *</label>
        <div className="relative">
          <select
            required
            name="business_type"
            value={formValues.business_type}
            onChange={handleChange}
            className={selectBase}
          >
            <option value="" disabled>Select type</option>
            {businessTypeOptions.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>
          <ChevronDown />
        </div>
      </div>

      <div>
        <p className={labelBase}>Where do you operate? *</p>
        <p className="text-xs text-zinc-400 mb-2">
          Used to show your business to nearby customers and to match relevant local ads on your page.
          {!formValues.state && <span className="text-amber-400"> Please select your state.</span>}
        </p>
        <LocationFields
          state={formValues.state || ''}
          city={formValues.city || ''}
          onChange={setField || ((name, value) => handleChange({ target: { name, value } }))}
          inputClass={`${inputBase} appearance-none pr-8`}
          labelClass="block text-xs font-medium text-zinc-400 mb-1"
          idPrefix="signup"
        />
      </div>

      {currentTypeFeatures && (
        <div className="bg-zinc-800/50 border border-zinc-700/50 rounded-xl p-3 mt-2">
          <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider mb-2">
            Based on your business type, your page will include:
          </p>
          <div className="flex flex-wrap gap-2">
            {currentTypeFeatures.servicesEnabled && (
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-zinc-400 bg-zinc-800/50 border border-zinc-700/50 px-2 py-1 rounded-lg">
                <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                </svg>
                Services
              </span>
            )}
            {currentTypeFeatures.productsEnabled && (
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-zinc-400 bg-zinc-800/50 border border-zinc-700/50 px-2 py-1 rounded-lg">
                <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                </svg>
                Products
              </span>
            )}
            {currentTypeFeatures.carsEnabled && (
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-zinc-400 bg-zinc-800/50 border border-zinc-700/50 px-2 py-1 rounded-lg">
                <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                </svg>
                Car Listings
              </span>
            )}
            {currentTypeFeatures.foodEnabled && (
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-zinc-400 bg-zinc-800/50 border border-zinc-700/50 px-2 py-1 rounded-lg">
                <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                </svg>
                Food Ordering
              </span>
            )}
            {currentTypeFeatures.propertiesEnabled && (
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-zinc-400 bg-zinc-800/50 border border-zinc-700/50 px-2 py-1 rounded-lg">
                <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                </svg>
                Property Listings
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}