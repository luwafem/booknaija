// src/components/ads/Five9Attribution.jsx
// Always-on attribution strip on business pages. Remains visible even when the
// business is ad-free (the ad-free add-on only hides ad containers).
import { Link } from 'react-router-dom';
import { readableAccent } from '../bio/siteUtils';

export default function Five9Attribution({ accent = '#c8a97e', dark = false, className = '' }) {
  const linkColor = readableAccent(accent, dark, dark ? '#111114' : '#fafafa');
  return (
    <div className={`w-full text-center ${className}`}>
      <p className={`text-[11px] ${dark ? 'text-zinc-400' : 'text-zinc-500'}`}>
        This website was built with{' '}
        <Link to="/" className="font-bold hover:underline" style={{ color: linkColor }}>
          Five9
        </Link>
        {' · '}
        <Link
          to="/signup"
          className="font-semibold underline underline-offset-2 hover:opacity-80 transition-opacity"
          style={{ color: linkColor }}
        >
          Create your own free website
        </Link>
      </p>
    </div>
  );
}
