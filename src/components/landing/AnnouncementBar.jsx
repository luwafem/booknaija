import { Link } from 'react-router-dom';

export default function AnnouncementBar() {
  return (
    <div className="bg-lime-400 text-black text-center py-2 px-4 text-xs sm:text-sm font-bold">
      <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5">
        <span className="relative flex h-1.5 w-1.5">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-black opacity-40" />
          <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-black" />
        </span>
        <span>
          Every business gets a free website. Ads keep it free.
        </span>
        <Link
          to="/signup"
          className="underline underline-offset-2 font-extrabold hover:text-lime-900 transition-colors ml-1"
        >
          Create yours free
        </Link>
      </div>
    </div>
  );
}
