// src/components/ui/modalTheme.js
// Shared visual tokens for dialogs. Storefront dialogs follow the business
// theme (white surface or zinc-900 surface) and dashboard/admin dialogs use the
// same dark zinc-900 surface as the rest of those tools.

export const modalThemes = {
  light: {
    panel: 'border-zinc-200 bg-white text-zinc-900 shadow-[0_28px_90px_-32px_rgba(24,24,27,0.45)]',
    headerBorder: 'border-zinc-200/80',
    footerBorder: 'border-zinc-200/80',
    eyebrow: 'text-zinc-500',
    title: 'text-zinc-900',
    description: 'text-zinc-600',
    close:
      'border-zinc-200 bg-white text-zinc-500 shadow-sm hover:border-zinc-300 hover:bg-zinc-100 hover:text-zinc-900',
    focusRing: '#18181b',
  },
  dark: {
    panel: 'border-white/10 bg-zinc-900 text-zinc-100 shadow-[0_28px_90px_-32px_rgba(0,0,0,0.85)]',
    headerBorder: 'border-white/10',
    footerBorder: 'border-white/10',
    eyebrow: 'text-zinc-400',
    title: 'text-white',
    description: 'text-zinc-400',
    close:
      'border-white/10 bg-white/[0.04] text-zinc-400 hover:border-white/20 hover:bg-white/10 hover:text-white',
    focusRing: '#e4e4e7',
  },
};

export const modalSizes = {
  sm: 'max-w-sm',
  md: 'max-w-md',
  lg: 'max-w-lg',
  xl: 'max-w-xl',
  '2xl': 'max-w-2xl',
  '3xl': 'max-w-3xl',
  '4xl': 'max-w-4xl',
  '5xl': 'max-w-5xl',
};
