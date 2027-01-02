import Modal from '../ui/Modal';

const fieldCls =
  'w-full rounded-xl border border-white/10 bg-white/[0.03] px-4 py-2.5 text-sm text-white placeholder:text-zinc-500 transition-colors focus:border-white/25 focus:outline-none focus:ring-2 focus:ring-white/10';
const labelCls =
  'mb-1.5 block text-[10px] font-semibold uppercase tracking-[0.16em] text-zinc-400';

export default function EditBusinessModal({ show, onClose, business, editForm, setEditForm, onSave, saving }) {
  if (!show || !business) return null;

  const handleChange = (field, value) => {
    setEditForm(prev => ({ ...prev, [field]: value }));
  };

  return (
    <Modal
      open={show}
      onClose={saving ? undefined : onClose}
      theme="dark"
      size="lg"
      eyebrow="Business directory"
      title="Edit business"
      description={`Update the public details for ${business.name || 'this business'}.`}
      showClose={!saving}
      bodyClassName="px-5 py-5 sm:px-6 sm:py-6"
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="inline-flex h-10 items-center justify-center rounded-full border border-white/10 bg-white/[0.03] px-5 text-sm font-semibold text-zinc-300 transition-colors hover:bg-white/[0.08] disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="edit-business-form"
            disabled={saving}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-full bg-white px-6 text-sm font-semibold text-zinc-900 transition-colors hover:bg-zinc-200 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving ? (
              <>
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-zinc-300 border-t-zinc-900" />
                Saving...
              </>
            ) : (
              'Save changes'
            )}
          </button>
        </div>
      }
    >
      <form
        id="edit-business-form"
        onSubmit={(e) => {
          e.preventDefault();
          onSave();
        }}
        className="space-y-4"
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="edit-biz-name" className={labelCls}>Business name</label>
            <input
              id="edit-biz-name"
              type="text"
              value={editForm.name || ''}
              onChange={e => handleChange('name', e.target.value)}
              placeholder="e.g. Glow Salon"
              className={fieldCls}
              data-autofocus
            />
          </div>
          <div>
            <label htmlFor="edit-biz-email" className={labelCls}>Email</label>
            <input
              id="edit-biz-email"
              type="email"
              value={editForm.email || ''}
              onChange={e => handleChange('email', e.target.value)}
              placeholder="hello@example.com"
              className={fieldCls}
            />
          </div>
          <div>
            <label htmlFor="edit-biz-phone" className={labelCls}>Phone</label>
            <input
              id="edit-biz-phone"
              type="text"
              value={editForm.phone || ''}
              onChange={e => handleChange('phone', e.target.value)}
              placeholder="0801 234 5678"
              className={fieldCls}
            />
          </div>
          <div>
            <label htmlFor="edit-biz-location" className={labelCls}>Location</label>
            <input
              id="edit-biz-location"
              type="text"
              value={editForm.location || ''}
              onChange={e => handleChange('location', e.target.value)}
              placeholder="Lekki, Lagos"
              className={fieldCls}
            />
          </div>
        </div>

        <div>
          <label htmlFor="edit-biz-tagline" className={labelCls}>Tagline</label>
          <input
            id="edit-biz-tagline"
            type="text"
            value={editForm.tagline || ''}
            onChange={e => handleChange('tagline', e.target.value)}
            placeholder="One line that sums up the business"
            className={fieldCls}
          />
        </div>

        <div>
          <label htmlFor="edit-biz-bio" className={labelCls}>Bio</label>
          <textarea
            id="edit-biz-bio"
            value={editForm.bio || ''}
            onChange={e => handleChange('bio', e.target.value)}
            rows="3"
            placeholder="Short description shown on the storefront"
            className={`${fieldCls} resize-none`}
          />
        </div>

        {/* ─── BUSINESS TYPE ───
            Values must match the canonical long forms in
            src/hooks/useSignup.js ALL_BUSINESS_TYPES and
            netlify/functions/save-business.cjs FEATURE_MATRIX.

            The previous list used short forms ('Skin Care', 'Fashion',
            'Restaurant', 'Auto') which did not match what the signup
            form saves. Editing a business to a type the DB didn't
            recognise would cause getFeaturesForType to fall through to
            the default, silently zeroing out its feature flags.

            Also note: save-business.cjs accepts both forms via the
            FEATURE_MATRIX legacy entries, so a business saved under
            the old short form (before this fix) will still resolve to
            the correct flags. The dropdown here only offers long forms,
            which is what new saves should write. */}
        <div>
          <label htmlFor="edit-biz-type" className={labelCls}>Business type</label>
          <select
            id="edit-biz-type"
            value={editForm.business_type || ''}
            onChange={e => handleChange('business_type', e.target.value)}
            className={`${fieldCls} [&>option]:bg-zinc-900 [&>option]:text-zinc-100`}
          >
            <option value="">Select business type</option>
            <option value="Lash Artist">Lash Artist</option>
            <option value="Hair Stylist">Hair Stylist</option>
            <option value="Makeup Artist">Makeup Artist</option>
            <option value="Nail Technician">Nail Technician</option>
            <option value="Skin Care / Facialist">Skin Care / Facialist</option>
            <option value="Fashion / Boutique">Fashion / Boutique</option>
            <option value="Restaurant / Food">Restaurant / Food</option>
            <option value="Auto Dealer / Rental">Auto Dealer / Rental</option>
            <option value="Real Estate">Real Estate</option>
            <option value="Shortlet">Shortlet</option>
            <option value="Cleaner">Cleaner</option>
            <option value="Tutor">Tutor</option>
            <option value="Other">Other</option>
          </select>
        </div>
      </form>
    </Modal>
  );
}
