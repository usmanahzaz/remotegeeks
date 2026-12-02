import { hit, ipFrom } from '@/lib/rate-limit';
import { CORS, NO_STORE, OAuthError } from '@/lib/launchpad/oauth/core';
import { registerClient } from '@/lib/launchpad/oauth/store';

export const dynamic = 'force-dynamic';

/** Dynamic client registration (RFC 7591): Claude registers itself here when a customer adds the connector. */
export async function POST(req: Request) {
  const ip = ipFrom(req.headers);
  const headers = { ...CORS, ...NO_STORE };
  if (!hit('lpoauthreg', ip)) return Response.json({ error: 'slow_down', error_description: 'Too many registrations. Try again later.' }, { status: 429, headers });
  const meta = await req.json().catch(() => null);
  if (!meta || typeof meta !== 'object' || Array.isArray(meta)) return Response.json({ error: 'invalid_client_metadata', error_description: 'Send the client metadata as a JSON object.' }, { status: 400, headers });
  try {
    return Response.json(await registerClient(meta as Record<string, unknown>, ip), { status: 201, headers });
  } catch (err) {
    if (err instanceof OAuthError) return Response.json(err.body(), { status: err.status, headers });
    console.error('[launchpad] oauth register failed', err);
    return Response.json({ error: 'server_error', error_description: 'Registration failed. Try again.' }, { status: 500, headers });
  }
}
export const OPTIONS = () => new Response(null, { status: 204, headers: CORS });
