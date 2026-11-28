/**
 * Domain name helpers shared by the portal (browser) and the server. No server imports here.
 */
const LABEL = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

/** "https://www.My-Brand.com/path" → { name: "my-brand", tld: "com" }; "mybrand" → { name: "mybrand" }. */
export function parseQuery(raw: string): { name: string; tld?: string } | null {
  let q = raw.trim().toLowerCase();
  q = q.replace(/^[a-z]+:\/\//, '').replace(/^www\./, '').split(/[/?#\s]/)[0] ?? '';
  q = q.replace(/[^a-z0-9.-]/g, '');
  if (!q) return null;
  const dot = q.indexOf('.');
  const name = dot === -1 ? q : q.slice(0, dot);
  const tld = dot === -1 ? undefined : q.slice(dot + 1).replace(/\.$/, '') || undefined;
  if (!LABEL.test(name) || name.includes('--') && name.slice(2, 4) !== '--') return null;
  if (tld && !/^[a-z0-9-]+(\.[a-z0-9-]+)*$/.test(tld)) return null;
  return { name, tld };
}

export const isValidDomain = (d: string) => {
  const p = parseQuery(d);
  return !!p?.tld && `${p.name}.${p.tld}` === d.toLowerCase();
};

export type CartItem = { domain: string; kind: 'register' | 'transfer'; years: number };

/** Price of a cart line in USD: first year (promo if any) + renewals for extra years; transfers include 1 year. */
export function linePrice(item: CartItem, p: { register: number; renew: number; transfer: number | null; promo: number | null }) {
  if (item.kind === 'transfer') return p.transfer ?? p.renew;
  const first = p.promo ?? p.register;
  return Math.round((first + p.renew * Math.max(0, item.years - 1)) * 100) / 100;
}

export const tldOf = (domain: string) => `.${domain.slice(domain.indexOf('.') + 1)}`;
