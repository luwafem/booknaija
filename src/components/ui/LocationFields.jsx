// src/components/ui/LocationFields.jsx
// State + city picker backed by src/data/nigeriaLocations.js.
// Used in signup, onboarding, and the business dashboard.
import { NIGERIA_LOCATIONS, getCitiesForState, canonicalState } from '../../data/nigeriaLocations';

export default function LocationFields({
  state = '',
  city = '',
  onChange,
  inputClass = 'w-full bg-zinc-800 border border-zinc-700 text-white text-sm rounded-xl px-4 py-3 focus:outline-none focus:border-zinc-500 focus:ring-2 focus:ring-zinc-500 transition-all duration-200',
  labelClass = 'block text-xs font-medium text-zinc-400 mb-1.5',
  wrapperClass = '',
  idPrefix = 'loc',
}) {
  const canonical = canonicalState(state);
  const cities = getCitiesForState(canonical);
  // Keep an existing custom city selectable even if it isn't in the canonical list.
  const options = city && !cities.some((c) => c.toLowerCase() === city.toLowerCase()) ? [city, ...cities] : cities;

  const handleState = (e) => {
    const nextState = e.target.value;
    const nextCities = getCitiesForState(nextState);
    const keepCity = city && nextCities.some((c) => c.toLowerCase() === city.toLowerCase());
    onChange('state', nextState);
    onChange('city', keepCity ? city : '');
  };

  return (
    <div className={`grid grid-cols-1 sm:grid-cols-2 gap-3 ${wrapperClass}`}>
      <div>
        <label htmlFor={`${idPrefix}-state`} className={labelClass}>State</label>
        <select
          id={`${idPrefix}-state`}
          name="state"
          value={canonical || ''}
          onChange={handleState}
          className={inputClass}
        >
          <option value="">Select state</option>
          {NIGERIA_LOCATIONS.map((loc) => (
            <option key={loc.state} value={loc.state}>{loc.state === 'FCT' ? 'FCT (Abuja)' : loc.state}</option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor={`${idPrefix}-city`} className={labelClass}>City / Town</label>
        <select
          id={`${idPrefix}-city`}
          name="city"
          value={city || ''}
          onChange={(e) => onChange('city', e.target.value)}
          className={inputClass}
          disabled={!canonical}
        >
          <option value="">{canonical ? 'Select city' : 'Select a state first'}</option>
          {options.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
      </div>
    </div>
  );
}
