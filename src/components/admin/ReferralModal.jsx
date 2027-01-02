import Modal from '../ui/Modal';

function formatDate(value) {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function ReferralModal({ show, onClose, affiliate, referrals }) {
  if (!show || !affiliate) return null;

  const list = Array.isArray(referrals) ? referrals : [];
  const totalCommission = list.reduce(
    (sum, ref) => sum + (Number(ref.affiliate_commission_month) || 0),
    0
  );

  return (
    <Modal
      open={show}
      onClose={onClose}
      theme="dark"
      size="2xl"
      eyebrow="Affiliate programme"
      title={`Referrals by ${affiliate.name || 'affiliate'}`}
      description={`${list.length} referred ${list.length === 1 ? 'business' : 'businesses'} · ${totalCommission} commission ${totalCommission === 1 ? 'month' : 'months'} earned`}
      bodyClassName="px-5 py-5 sm:px-6 sm:py-6"
    >
      {list.length === 0 ? (
        <div className="flex flex-col items-center rounded-2xl border border-dashed border-white/10 bg-white/[0.02] px-6 py-10 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-full border border-white/10 bg-white/[0.03] text-zinc-500">
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75">
              <path strokeLinecap="round" strokeLinejoin="round" d="M18 18.72a9.094 9.094 0 003.741-.479 3 3 0 00-4.682-2.72m.94 3.198l.001.031c0 .225-.012.447-.037.666A11.944 11.944 0 0112 21c-2.17 0-4.207-.576-5.963-1.584A6.062 6.062 0 016 18.719m12 0a5.971 5.971 0 00-.941-3.197m0 0A5.995 5.995 0 0012 12.75a5.995 5.995 0 00-5.058 2.772m0 0a3 3 0 00-4.681 2.72 8.986 8.986 0 003.74.477m.94-3.197a5.971 5.971 0 00-.94 3.197M15 6.75a3 3 0 11-6 0 3 3 0 016 0zm6 3a2.25 2.25 0 11-4.5 0 2.25 2.25 0 014.5 0zm-13.5 0a2.25 2.25 0 11-4.5 0 2.25 2.25 0 014.5 0z" />
            </svg>
          </span>
          <p className="mt-3 text-sm font-medium text-zinc-200">No referrals yet</p>
          <p className="mt-1 text-xs text-zinc-500">
            Businesses that sign up with this affiliate&apos;s link will appear here.
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-white/10">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[420px] text-left text-sm">
              <thead className="bg-white/[0.03] text-[10px] uppercase tracking-[0.16em] text-zinc-500">
                <tr>
                  <th scope="col" className="px-4 py-3 font-semibold">Business</th>
                  <th scope="col" className="hidden px-4 py-3 font-semibold sm:table-cell">Referred on</th>
                  <th scope="col" className="px-4 py-3 text-right font-semibold">Commission months</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {list.map(ref => (
                  <tr key={ref.slug || ref.id || ref.name} className="transition-colors hover:bg-white/[0.03]">
                    <td className="px-4 py-3">
                      <span className="block truncate font-medium text-zinc-100">{ref.name}</span>
                      {ref.slug && (
                        <span className="mt-0.5 block truncate text-[11px] text-zinc-500">/{ref.slug}</span>
                      )}
                    </td>
                    <td className="hidden px-4 py-3 text-xs text-zinc-400 sm:table-cell">
                      {formatDate(ref.created_at)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <span className="inline-flex min-w-[2rem] items-center justify-center rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-0.5 text-xs font-semibold tabular-nums text-zinc-200">
                        {ref.affiliate_commission_month || 0}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </Modal>
  );
}
