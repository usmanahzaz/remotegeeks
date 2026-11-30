import crypto from 'crypto';
import { syncActiveDeployments } from '@/lib/launchpad/service';

export const dynamic = 'force-dynamic';

/**
 * Coolify notification webhook (Coolify → Notifications → Webhook, URL:
 * https://portal.remotegeeks.com/api/launchpad/coolify/webhook?secret=<LAUNCHPAD_COOLIFY_WEBHOOK_SECRET>).
 * We don't rely on the payload's shape: any authenticated call makes us re-check running deployments
 * straight away. The every-minute background sync stays as the fallback.
 */
export async function POST(req: Request) {
  const expected = process.env.LAUNCHPAD_COOLIFY_WEBHOOK_SECRET ?? '';
  const got = new URL(req.url).searchParams.get('secret') ?? req.headers.get('x-launchpad-secret') ?? '';
  if (expected.length < 16 || got.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(got), Buffer.from(expected))) {
    return new Response('Unauthorized', { status: 401 });
  }
  await req.text().catch(() => ''); // body ignored on purpose (see above)
  syncActiveDeployments().catch((err) => console.error('[launchpad] webhook sync failed', err));
  return Response.json({ ok: true });
}
