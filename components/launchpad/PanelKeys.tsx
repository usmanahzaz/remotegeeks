'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/** Esc closes the app panel (back to the board), unless a dialog or a field is in use; the open app's card stays in view. */
export function PanelKeys({ closeHref }: { closeHref: string }) {
  const router = useRouter();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.closest('input, textarea, select, [contenteditable], [role="dialog"]') || document.querySelector('[role="dialog"]'))) return;
      router.push(closeHref);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [router, closeHref]);
  // Keep the open app's card in view on the board
  useEffect(() => { document.querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'nearest' }); }, []);
  return null;
}
