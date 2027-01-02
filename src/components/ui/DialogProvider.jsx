// src/components/ui/DialogProvider.jsx
// Promise-based, branded replacements for window.confirm / alert / prompt.
// Mount once near the app root and call useDialogs() anywhere below it:
//
//   const { confirm, notice, prompt } = useDialogs();
//   if (!(await confirm({ title: 'Remove domain?', tone: 'danger' }))) return;
//   await notice({ title: 'Copied', tone: 'success' });
//   const value = await prompt({ title: 'Commission rate', inputType: 'number' });
//
// confirm resolves to a boolean, prompt resolves to a trimmed string or null
// (when cancelled), and notice resolves once dismissed.
import { useCallback, useId, useMemo, useRef, useState } from 'react';
import Modal from './Modal';
import ConfirmDialog from './ConfirmDialog';
import { DialogContext } from './dialogContext';

const SECONDARY_BTN =
  'inline-flex h-10 items-center justify-center rounded-full border border-white/10 bg-white/[0.03] px-5 text-sm font-semibold text-zinc-300 transition-colors hover:bg-white/[0.08] disabled:opacity-50';
const PRIMARY_BTN =
  'inline-flex h-10 items-center justify-center rounded-full bg-white px-5 text-sm font-semibold text-zinc-900 transition-colors hover:bg-zinc-200 disabled:opacity-50';

export function DialogProvider({ children }) {
  const [queue, setQueue] = useState([]);
  const resolversRef = useRef(new Map());
  const seqRef = useRef(0);

  const ask = useCallback((kind, options = {}) => {
    return new Promise((resolve) => {
      const id = ++seqRef.current;
      resolversRef.current.set(id, resolve);
      setQueue((q) => [...q, { id, kind, options }]);
    });
  }, []);

  const settle = useCallback((id, result) => {
    const resolve = resolversRef.current.get(id);
    if (!resolve) return;
    resolversRef.current.delete(id);
    resolve(result);
    setQueue((q) => q.filter((entry) => entry.id !== id));
  }, []);

  const api = useMemo(
    () => ({
      confirm: (options) => ask('confirm', options),
      notice: (options) => ask('notice', options),
      prompt: (options) => ask('prompt', options),
    }),
    [ask]
  );

  const current = queue[0] || null;

  return (
    <DialogContext.Provider value={api}>
      {children}
      {current && current.kind === 'confirm' && (
        <ConfirmDialog
          key={current.id}
          open
          onClose={() => settle(current.id, false)}
          onConfirm={() => settle(current.id, true)}
          {...current.options}
        />
      )}
      {current && current.kind === 'notice' && (
        <NoticeDialog
          key={current.id}
          options={current.options}
          onResolve={() => settle(current.id, undefined)}
        />
      )}
      {current && current.kind === 'prompt' && (
        <PromptDialog
          key={current.id}
          options={current.options}
          onResolve={(value) => settle(current.id, value)}
          onCancel={() => settle(current.id, null)}
        />
      )}
    </DialogContext.Provider>
  );
}

function NoticeDialog({ options, onResolve }) {
  const {
    title = 'Notice',
    description,
    buttonLabel = 'Got it',
    tone = 'info',
    eyebrow,
  } = options;

  const defaultEyebrow =
    tone === 'error' ? 'Something went wrong' : tone === 'success' ? 'All done' : 'Notice';
  const iconStyles =
    tone === 'error'
      ? 'border-red-500/30 bg-red-500/10 text-red-300'
      : tone === 'success'
        ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
        : 'border-white/10 bg-white/[0.05] text-zinc-300';

  return (
    <Modal
      open
      onClose={onResolve}
      theme="dark"
      size="sm"
      title={title}
      eyebrow={eyebrow || defaultEyebrow}
      showClose={false}
      bodyClassName="px-5 py-5 sm:px-6"
      footer={
        <div className="flex justify-end">
          <button type="button" data-autofocus onClick={onResolve} className={PRIMARY_BTN}>
            {buttonLabel}
          </button>
        </div>
      }
    >
      <div className="flex items-start gap-3">
        <span className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border ${iconStyles}`}>
          <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
            {tone === 'error' ? (
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" />
            ) : tone === 'success' ? (
              <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
            ) : (
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m0 3.75h.008v.008H12v-.008zM12 3l9 16.5H3L12 3z" />
            )}
          </svg>
        </span>
        <p className="pt-1.5 text-[13px] leading-relaxed text-zinc-300">
          {description || 'This action has been completed.'}
        </p>
      </div>
    </Modal>
  );
}

function PromptDialog({ options, onResolve, onCancel }) {
  const {
    title = 'Enter a value',
    description,
    eyebrow = 'Please provide',
    label,
    defaultValue = '',
    placeholder = '',
    multiline = false,
    rows = 5,
    inputType = 'text',
    inputMode,
    confirmLabel = 'Continue',
    cancelLabel = 'Cancel',
    readOnly = false,
    hint,
    validate,
  } = options;

  const [value, setValue] = useState(defaultValue === null || defaultValue === undefined ? '' : String(defaultValue));
  const [error, setError] = useState('');
  const inputRef = useRef(null);
  const reactId = useId().replace(/:/g, '');
  const inputId = `prompt-input-${reactId}`;
  const formId = `prompt-form-${reactId}`;

  const handleSubmit = (e) => {
    if (e && e.preventDefault) e.preventDefault();
    const trimmed = value.trim();
    if (validate) {
      const message = validate(trimmed, value);
      if (message) {
        setError(message);
        if (inputRef.current && inputRef.current.focus) inputRef.current.focus();
        return;
      }
    }
    onResolve(trimmed);
  };

  const fieldClass =
    'w-full rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3 text-sm text-white placeholder-zinc-500 transition-colors focus:border-white/30 focus:bg-white/[0.06] focus:outline-none';

  return (
    <Modal
      open
      onClose={onCancel}
      theme="dark"
      size="sm"
      title={title}
      eyebrow={eyebrow}
      description={description}
      initialFocusRef={inputRef}
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" onClick={onCancel} className={SECONDARY_BTN}>
            {cancelLabel}
          </button>
          <button type="submit" form={formId} className={PRIMARY_BTN}>
            {confirmLabel}
          </button>
        </div>
      }
    >
      <form id={formId} onSubmit={handleSubmit} className="px-5 py-5 sm:px-6" noValidate>
        {label && (
          <label htmlFor={inputId} className="mb-2 block text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-400">
            {label}
          </label>
        )}
        {multiline ? (
          <textarea
            id={inputId}
            ref={inputRef}
            rows={rows}
            value={value}
            readOnly={readOnly}
            placeholder={placeholder}
            onChange={(e) => {
              setValue(e.target.value);
              if (error) setError('');
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) handleSubmit(e);
            }}
            className={`${fieldClass} resize-y font-mono text-xs leading-relaxed`}
          />
        ) : (
          <input
            id={inputId}
            ref={inputRef}
            type={inputType}
            inputMode={inputMode}
            value={value}
            readOnly={readOnly}
            placeholder={placeholder}
            onChange={(e) => {
              setValue(e.target.value);
              if (error) setError('');
            }}
            className={fieldClass}
          />
        )}
        {error ? (
          <p role="alert" className="mt-2 text-xs text-red-300">
            {error}
          </p>
        ) : hint ? (
          <p className="mt-2 text-[11px] leading-relaxed text-zinc-500">{hint}</p>
        ) : null}
      </form>
    </Modal>
  );
}
