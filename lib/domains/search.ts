import 'server-only';
import { getPayloadClient } from '@/lib/panel/session';
import { getDomainPrices, type DomainPrice } from '@/lib/pricing/catalog';
import { getRegistrar } from '@/lib/suppliers';
import { parseQuery } from './names';
import { friendly } from '@/lib/orders/forms';

/**
 * Domain search: availability and prices for a name across our extensions. Shared by the portal (signed in) and the
 * public Domains page (anyone, limited per visitor); callers do their own rate limiting.
 */

export type SearchResult = {
  domain: string;
  status: 'available' | 'taken' | 'unknown';
  price: number; // first year (promo if any), or transfer price
  regular: number; // first-year price without promo
  renew: number;
  transfer: number | null;
  minYears: number;
  maxYears: number;
};

export async function runDomainSearch(query: string, mode: 'register' | 'transfer' = 'register'): Promise<{ results?: SearchResult[]; error?: string }> {
  const q = parseQuery(query);
  if (!q) return { error: 'Enter a name like yourbrand or yourbrand.com — letters, numbers and hyphens only.' };
  const prices = await getDomainPrices();
  if (!prices.length) return { error: 'Domain sales open shortly.' };
  const byExt = new Map(prices.map((p) => [p.extension, p]));

  let wanted: DomainPrice[];
  if (q.tld) {
    const exact = byExt.get(`.${q.tld}`);
    if (!exact) return { error: `We don’t sell .${q.tld} domains yet.` };
    wanted = mode === 'transfer' ? [exact] : [exact, ...prices.filter((p) => p !== exact && p.popular), ...prices.filter((p) => p !== exact && !p.popular)].slice(0, 10);
  } else {
    if (mode === 'transfer') return { error: 'Enter the full domain you want to transfer, e.g. yourbrand.com' };
    wanted = [...prices.filter((p) => p.popular), ...prices.filter((p) => !p.popular)].slice(0, 10);
  }

  const supplier = await getRegistrar(await getPayloadClient(), undefined);
  if (!supplier) return { error: 'Domain search is temporarily unavailable. Please try again soon.' };
  try {
    const names = wanted.map((p) => `${q.name}${p.extension}`);
    const found = new Map((await supplier.registrar.checkAvailability(names)).map((a) => [a.domain, a.status]));
    return {
      results: wanted.map((p) => {
        const domain = `${q.name}${p.extension}`;
        const first = p.promo ?? p.register;
        return { domain, status: found.get(domain) ?? 'unknown', price: mode === 'transfer' ? (p.transfer ?? p.renew) : first, regular: p.register, renew: p.renew, transfer: p.transfer, minYears: p.minYears, maxYears: p.maxYears };
      }),
    };
  } catch (err) {
    return { error: friendly(err) };
  }
}
