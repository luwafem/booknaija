// src/components/ui/ConfirmDialog.jsx
// Branded replacement for window.confirm() inside the admin and dashboard UI.
import { useState } from 'react';
import Modal from './Modal';

export default function ConfirmDialog({
  open = true,
  onClose,
  onConfirm,
  title = 'Are you sure?',
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'danger',
}) {
  const [busy, setBusy] = useState(false);

  const handleConfirm = async () => {
    if (busy) return;
    setBusy(true);
    try {
      if (onConfirm) await onConfirm();
      if (onClose) onClose();
    } finally {
      setBusy(false);
    }
  };

  const danger =
    'inline-flex h-10 items-center justify-center rounded-full bg-red-600 px-5 text-sm font-semibold text-white transition-colors hover:bg-red-500 disabled:opacity-50';
  const primary =
    'inline-flex h-10 items-center justify-center rounded-full bg-white px-5 text-sm font-semibold text-zinc-900 transition-colors hover:bg-zinc-200 disabled:opacity-50';

  return (
    <Modal
      open={open}
      onClose={busy ? undefined : onClose}
      theme="dark"
      size="sm"
      title={title}
      eyebrow="Please confirm"
      description={description}
      showClose={!busy}
      bodyClassName="hidden"
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            data-autofocus
            onClick={onClose}
            disabled={busy}
            className="inline-flex h-10 items-center justify-center rounded-full border border-white/10 bg-white/[0.03] px-5 text-sm font-semibold text-zinc-300 transition-colors hover:bg-white/[0.08] disabled:opacity-50"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={busy}
            className={tone === 'danger' ? danger : primary}
          >
            {busy ? 'Working...' : confirmLabel}
          </button>
        </div>
      }
    />
  );
}
