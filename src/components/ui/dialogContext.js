// src/components/ui/dialogContext.js
// Context and hook for the promise-based dialog API (confirm / notice / prompt).
import { createContext, useContext } from 'react';

export const DialogContext = createContext(null);

export function useDialogs() {
  const ctx = useContext(DialogContext);
  if (!ctx) throw new Error('useDialogs must be used inside <DialogProvider>.');
  return ctx;
}
