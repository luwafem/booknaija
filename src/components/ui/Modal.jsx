// src/components/ui/Modal.jsx
// Shared dialog shell used by storefront, dashboard and admin modals.
// Handles portal, backdrop, focus trap, Escape close, scroll lock and the
// consistent zinc/accent visual language.
import { useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { XIcon } from '../Icons';
import { useDialog } from './dialogA11y';
import { modalSizes, modalThemes } from './modalTheme';

export function CloseButton({ onClick, theme = 'light', label = 'Close dialog', className = '' }) {
  const tokens = modalThemes[theme] || modalThemes.light;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      data-dialog-close
      className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border transition-colors ${tokens.close} ${className}`}
    >
      <XIcon className="h-4 w-4" />
    </button>
  );
}

export default function Modal({
  open = true,
  onClose,
  title,
  eyebrow,
  description,
  children,
  footer,
  size = 'md',
  theme = 'light',
  accent,
  showClose = true,
  closeOnBackdrop = true,
  hideHeader = false,
  className = '',
  bodyClassName = '',
  headerClassName = '',
  footerClassName = '',
  ariaLabel,
  initialFocusRef,
}) {
  if (!open || typeof document === 'undefined') return null;
  return createPortal(
    <ModalSurface
      onClose={onClose}
      title={title}
      eyebrow={eyebrow}
      description={description}
      footer={footer}
      size={size}
      theme={theme}
      accent={accent}
      showClose={showClose}
      closeOnBackdrop={closeOnBackdrop}
      hideHeader={hideHeader}
      className={className}
      bodyClassName={bodyClassName}
      headerClassName={headerClassName}
      footerClassName={footerClassName}
      ariaLabel={ariaLabel}
      initialFocusRef={initialFocusRef}
    >
      {children}
    </ModalSurface>,
    document.body
  );
}

function ModalSurface({
  onClose,
  title,
  eyebrow,
  description,
  children,
  footer,
  size,
  theme,
  accent,
  showClose,
  closeOnBackdrop,
  hideHeader,
  className,
  bodyClassName,
  headerClassName,
  footerClassName,
  ariaLabel,
  initialFocusRef,
}) {
  const panelRef = useRef(null);
  const generatedId = useId().replace(/:/g, '');
  const headingId = title ? `dialog-title-${generatedId}` : undefined;
  useDialog({ onClose, panelRef, initialFocusRef });

  const tokens = modalThemes[theme] || modalThemes.light;
  const sizeClass = modalSizes[size] || modalSizes.md;
  const hasHeader = !hideHeader && Boolean(title || eyebrow || description || showClose);

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-6">
      <div
        className="absolute inset-0 animate-modal-fade bg-zinc-950/70 backdrop-blur-sm"
        aria-hidden="true"
        onClick={() => {
          if (closeOnBackdrop && onClose) onClose();
        }}
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={headingId}
        aria-label={!headingId ? ariaLabel : undefined}
        tabIndex={-1}
        className={`dialog-surface relative flex max-h-[calc(100dvh-1.5rem)] w-full animate-modal-pop flex-col overflow-hidden rounded-2xl border outline-none sm:max-h-[calc(100dvh-3rem)] sm:rounded-3xl ${sizeClass} ${tokens.panel} ${className}`}
        style={{ '--focus-ring': accent || tokens.focusRing }}
      >
        {hasHeader && (
          <div
            className={`flex shrink-0 items-start justify-between gap-4 border-b px-5 py-4 sm:px-6 sm:py-5 ${tokens.headerBorder} ${headerClassName}`}
          >
            <div className="min-w-0">
              {eyebrow && (
                <p className={`text-[10px] font-semibold uppercase tracking-[0.18em] ${tokens.eyebrow}`}>
                  {eyebrow}
                </p>
              )}
              {title && (
                <h2
                  id={headingId}
                  className={`text-base font-semibold tracking-tight sm:text-lg ${tokens.title} ${eyebrow ? 'mt-1' : ''}`}
                >
                  {title}
                </h2>
              )}
              {description && (
                <p className={`mt-1 text-xs leading-relaxed sm:text-[13px] ${tokens.description}`}>
                  {description}
                </p>
              )}
            </div>
            {showClose && <CloseButton theme={theme} onClick={onClose} />}
          </div>
        )}

        <div className={`min-h-0 flex-1 overflow-y-auto ${bodyClassName}`}>{children}</div>

        {footer && (
          <div
            className={`shrink-0 border-t px-5 py-4 sm:px-6 ${tokens.footerBorder} ${footerClassName}`}
          >
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
