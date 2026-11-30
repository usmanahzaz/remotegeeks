import { getPayloadClient } from '@/lib/panel/session';
import { audit } from '@/cms/audit';
import { githubAppConfig, verifyWebhookSignature } from '@/lib/launchpad/github/app';
import { appMatchesPush, parsePush, type PushEvent } from '@/lib/launchpad/github/push';
import { startDeployment } from '@/lib/launchpad/service';

export const dynamic = 'force-dynamic';

/**
 * GitHub App webhook (GitHub App settings → Webhook URL = this route, secret = GITHUB_APP_WEBHOOK_SECRET).
 * - push: redeploys every app on that repository + branch with auto-deploy on, through the normal deploy
 *   rules (suspended apps, build-minute limits). Coolify's own auto-deploy is off; this is the only trigger.
 * - installation: suspended / unsuspended / deleted on GitHub → the connection is paused or removed here.
 */

const seen: string[] = []; // recent delivery IDs, so a GitHub retry never deploys twice

export async function POST(req: Request) {
  const cfg = githubAppConfig();
  const raw = await req.text();
  if (!cfg?.webhookSecret || !verifyWebhookSignature(cfg.webhookSecret, raw, req.headers.get('x-hub-signature-256'))) {
    return new Response('Invalid signature', { status: 401 });
  }
  const delivery = req.headers.get('x-github-delivery') ?? '';
  if (delivery) {
    if (seen.includes(delivery)) return Response.json({ ok: true, duplicate: true });
    seen.push(delivery);
    if (seen.length > 1000) seen.shift();
  }
  const event = req.headers.get('x-github-event');
  let body: Record<string, unknown>;
  try { body = JSON.parse(raw); } catch { return new Response('Bad JSON', { status: 400 }); }
  const payload = await getPayloadClient();

  if (event === 'push') {
    const push = parsePush(body as PushEvent);
    if (!push) return Response.json({ ok: true, ignored: true });
    const installs = await payload.find({ collection: 'launchpad-github-installations', where: { and: [{ installationId: { equals: push.installationId } }, { suspendedAt: { exists: false } }, { mock: { not_equals: true } }] }, limit: 50, depth: 0, overrideAccess: true });
    if (!installs.docs.length) return Response.json({ ok: true, ignored: 'unknown installation' });
    const apps = await payload.find({
      collection: 'launchpad-apps',
      where: { and: [{ 'source.installation': { in: installs.docs.map((i) => i.id) } }, { 'source.branch': { equals: push.branch } }, { autoDeploy: { equals: true } }] },
      limit: 50, depth: 0, overrideAccess: true,
    });
    const targets = apps.docs.filter((a) => appMatchesPush(a, push));
    const results = await Promise.allSettled(targets.map((a) => startDeployment(a.id, { via: 'push' }, { commit: push.commit })));
    results.forEach((r, i) => { if (r.status === 'rejected') console.error(`[launchpad] push deploy skipped for ${targets[i].ref}:`, r.reason instanceof Error ? r.reason.message : r.reason); });
    return Response.json({ ok: true, deployed: results.filter((r) => r.status === 'fulfilled').length });
  }

  if (event === 'installation') {
    const action = String(body.action ?? '');
    const id = String((body.installation as { id?: number } | undefined)?.id ?? '');
    if (!id) return Response.json({ ok: true });
    const recs = await payload.find({ collection: 'launchpad-github-installations', where: { installationId: { equals: id } }, limit: 50, depth: 0, overrideAccess: true });
    const suspendedAt = action === 'suspend' || action === 'deleted' ? new Date().toISOString() : action === 'unsuspend' ? null : undefined;
    if (suspendedAt !== undefined) {
      for (const r of recs.docs) {
        await payload.update({ collection: 'launchpad-github-installations', id: r.id, overrideAccess: true, data: { suspendedAt } });
        await audit(payload, { action: `launchpad.github_${action}`, actorType: 'system', entity: 'launchpad-github-installations', entityId: String(r.id), meta: { installationId: id, account: r.accountLogin } });
      }
    }
    return Response.json({ ok: true });
  }

  return Response.json({ ok: true, ignored: event }); // ping, pull_request (preview deployments come later), …
}
