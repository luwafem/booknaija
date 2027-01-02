// src/components/ui/dialogA11y.js
// Shared focus trap, Escape handling and body scroll lock for every dialog,
// drawer and lightbox in the app. Keeps nested dialogs (for example a lightbox
// opened from a product quick view) working without fighting over focus.
import { useEffect, useId, useRef } from 'react';

export const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

const dialogStack = [];
const scrollState = { count: 0, overflow: '', paddingRight: '' };

function lockBodyScroll() {
  if (typeof document === 'undefined') return;
  if (scrollState.count === 0) {
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;
    scrollState.overflow = document.body.style.overflow;
    scrollState.paddingRight = document.body.style.paddingRight;
    document.body.style.overflow = 'hidden';
    if (scrollbarWidth > 0) {
      document.body.style.paddingRight = `${scrollbarWidth}px`;
    }
  }
  scrollState.count += 1;
}

function unlockBodyScroll() {
  if (typeof document === 'undefined') return;
  scrollState.count = Math.max(0, scrollState.count - 1);
  if (scrollState.count === 0) {
    document.body.style.overflow = scrollState.overflow;
    document.body.style.paddingRight = scrollState.paddingRight;
  }
}

export function useDialog({ open = true, onClose, panelRef, initialFocusRef, onKeyDown }) {
  const onCloseRef = useRef(onClose);
  const onKeyDownRef = useRef(onKeyDown);
  const id = useId();

  useEffect(() => {
    onCloseRef.current = onClose;
    onKeyDownRef.current = onKeyDown;
  }, [onClose, onKeyDown]);

  useEffect(() => {
    if (!open || typeof document === 'undefined') return undefined;

    const previousActive = document.activeElement;
    dialogStack.push(id);
    lockBodyScroll();

    const focusTimer = window.requestAnimationFrame(() => {
      const panel = panelRef.current;
      if (!panel) return;
      const custom = initialFocusRef && initialFocusRef.current;
      const auto = panel.querySelector('[data-autofocus]');
      const focusable = Array.from(panel.querySelectorAll(FOCUSABLE_SELECTOR)).filter(
        (node) => node.tabIndex !== -1 && !node.hasAttribute('data-dialog-close')
      );
      const target = custom || auto || focusable[0] || panel.querySelector('[data-dialog-close]') || panel;
      if (target && typeof target.focus === 'function') {
        target.focus({ preventScroll: true });
      }
    });

    const handleKeyDown = (event) => {
      if (dialogStack[dialogStack.length - 1] !== id) return;

      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        if (onCloseRef.current) onCloseRef.current();
        return;
      }

      if (event.key === 'Tab') {
        const panel = panelRef.current;
        if (!panel) return;
        const nodes = Array.from(panel.querySelectorAll(FOCUSABLE_SELECTOR)).filter(
          (node) => node.tabIndex !== -1 && (node.offsetWidth > 0 || node.offsetHeight > 0 || node === document.activeElement)
        );
        if (nodes.length === 0) {
          event.preventDefault();
          panel.focus({ preventScroll: true });
          return;
        }
        const first = nodes[0];
        const last = nodes[nodes.length - 1];
        const active = document.activeElement;
        if (event.shiftKey) {
          if (active === first || active === panel || !panel.contains(active)) {
            event.preventDefault();
            last.focus({ preventScroll: true });
          }
        } else if (active === last || !panel.contains(active)) {
          event.preventDefault();
          first.focus({ preventScroll: true });
        }
        return;
      }

      if (onKeyDownRef.current) onKeyDownRef.current(event);
    };

    document.addEventListener('keydown', handleKeyDown, true);

    return () => {
      window.cancelAnimationFrame(focusTimer);
      document.removeEventListener('keydown', handleKeyDown, true);
      const index = dialogStack.indexOf(id);
      if (index >= 0) dialogStack.splice(index, 1);
      unlockBodyScroll();
      if (
        previousActive &&
        typeof previousActive.focus === 'function' &&
        document.contains(previousActive)
      ) {
        previousActive.focus({ preventScroll: true });
      }
    };
  }, [open, id, panelRef, initialFocusRef]);
}
