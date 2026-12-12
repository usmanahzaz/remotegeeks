import { hit, ipFrom } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

/**
 * How long each step of opening the payment window took in the visitor's browser (components/pay), in the server
 * log as "[pay-timing]" so slow payments can be traced. Only whole numbers of milliseconds and a few flags are kept.
 */
export async function POST(req: Request) {
  if (!hit('clienterr', ipFrom(req.headers))) return new Response(null, { status: 204 });
  const text = await req.text().catch(() => '');
  if (!text || text.length > 2000) return new Response(null, { status: 204 });
  let b: Record<string, unknown>;
  try { b = JSON.parse(text) as Record<string, unknown>; } catch { return new Response(null, { status: 204 }); }
  const out: Record<string, number | boolean | string> = {};
  for (const [k, v] of Object.entries(b).slice(0, 20)) {
    if (!/^[a-zA-Z]{1,24}$/.test(k)) continue;
    if (typeof v === 'number' && Number.isFinite(v)) out[k] = Math.round(v);
    else if (typeof v === 'boolean') out[k] = v;
    else if (typeof v === 'string' && /^[\w .:-]{0,60}$/.test(v)) out[k] = v;
  }
  console.log('[pay-timing]', JSON.stringify(out));
  return new Response(null, { status: 204 });
}
