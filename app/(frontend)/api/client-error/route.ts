import { getPayload } from 'payload';
import config from '@payload-config';
import { audit } from '@/cms/audit';
import { hit, ipFrom } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

const clip = (v: unknown, n: number) => (typeof v === 'string' ? v.slice(0, n) : undefined);

/**
 * Crashes in a visitor's browser report themselves here (components/ErrorScreen.tsx), so we can see what happened on
 * their side. Kept in the audit log (action "client.error") and the server log. Anyone can post here, so it is
 * rate-limited, size-capped and stores only the fields below as plain text.
 */
export async function POST(req: Request) {
  const ip = ipFrom(req.headers);
  if (!hit('clienterr', ip)) return new Response(null, { status: 204 });
  const text = await req.text().catch(() => '');
  if (!text || text.length > 8000) return new Response(null, { status: 204 });
  let b: Record<string, unknown>;
  try { b = JSON.parse(text) as Record<string, unknown>; } catch { return new Response(null, { status: 204 }); }
  const meta = {
    where: clip(b.where, 20), message: clip(b.message, 500), name: clip(b.name, 80), stack: clip(b.stack, 3000), digest: clip(b.digest, 80), url: clip(b.url, 300),
    translated: b.translated === true, foreign: Array.isArray(b.foreign) ? b.foreign.filter((x) => typeof x === 'string').slice(0, 10).map((x) => (x as string).slice(0, 40)) : [],
  };
  console.error('[client-error]', JSON.stringify({ ...meta, ua: req.headers.get('user-agent')?.slice(0, 200) }));
  try {
    const payload = await getPayload({ config });
    await audit(payload, { action: 'client.error', actorType: 'anonymous', entity: 'pages', entityId: meta.url, meta, ip: ip === 'unknown' ? undefined : ip, userAgent: req.headers.get('user-agent')?.slice(0, 300) || undefined });
  } catch (err) {
    console.error('[client-error] not saved', err);
  }
  return new Response(null, { status: 204 });
}
