'use client';

import { useCallback, useEffect, useState } from 'react';
import type { CartItem } from '@/lib/domains/names';

/**
 * The domain cart lives in this browser only (localStorage) until checkout; the server re-checks every
 * name and price when the order is placed. Transfer codes are never stored here — they're typed at checkout.
 */
export type CartLine = CartItem & { price: number; renew: number; minYears: number; maxYears: number };
const KEY = 'rg-domain-cart';
const EVENT = 'rg-cart-change';

function read(): CartLine[] {
  try { return JSON.parse(localStorage.getItem(KEY) ?? '[]') as CartLine[]; } catch { return []; }
}
function write(lines: CartLine[]) {
  try { localStorage.setItem(KEY, JSON.stringify(lines)); } catch { /* private mode: cart lasts for this page only */ }
  window.dispatchEvent(new Event(EVENT));
}

export function useCart() {
  const [lines, setLines] = useState<CartLine[]>([]);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const sync = () => setLines(read());
    sync();
    setReady(true);
    window.addEventListener(EVENT, sync);
    window.addEventListener('storage', sync);
    return () => { window.removeEventListener(EVENT, sync); window.removeEventListener('storage', sync); };
  }, []);
  const add = useCallback((l: CartLine) => write([...read().filter((x) => x.domain !== l.domain), l].slice(0, 10)), []);
  const remove = useCallback((domain: string) => write(read().filter((x) => x.domain !== domain)), []);
  const setYears = useCallback((domain: string, years: number) => write(read().map((x) => (x.domain === domain ? { ...x, years } : x))), []);
  const clear = useCallback(() => write([]), []);
  return { lines, ready, add, remove, setYears, clear };
}

export const lineTotal = (l: CartLine) => (l.kind === 'transfer' ? l.price : Math.round((l.price + l.renew * Math.max(0, l.years - 1)) * 100) / 100);
