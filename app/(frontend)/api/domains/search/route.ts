import { headers } from 'next/headers';
import { runDomainSearch } from '@/lib/domains/search';
import { hit, ipFrom } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

/** Domain search for the public Domains page: availability and prices, no account needed. Buying happens in the portal. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const q = (url.searchParams.get('q') ?? '').slice(0, 100);
  const mode = url.searchParams.get('mode') === 'transfer' ? 'transfer' : 'register';
  const ip = ipFrom(await headers());
  if (!hit('publicsearch', ip) || !hit('publicsearchall', 'all')) return json({ error: 'You’re searching very quickly. Give it a moment and try again.' }, 429);
  const r = await runDomainSearch(q, mode);
  return json(r, r.error ? 400 : 200);
}
