import { getPayloadClient } from '@/lib/panel/session';
import { getProvider } from '@/lib/launchpad/provider';
import { isTerminal, syncDeployment } from '@/lib/launchpad/service';
import { customerOrgs, idOf, notFound, unauthorized } from '@/lib/launchpad/route-auth';
import { acquireSlot, hit } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

/**
 * Live build logs and status for one deployment (Server-Sent Events).
 * Events: `log` (array of lines + next offset), `status` (deployment status), `end`.
 * The connection closes after a few minutes; the browser reconnects with ?since=<offset>.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const who = await customerOrgs();
  if (!who) return unauthorized();
  // Each browser tab reconnects every few minutes; this only stops runaway clients
  if (!hit('lpstream', `c${who.customerId}`)) return new Response('Too many requests', { status: 429 });
  const payload = await getPayloadClient();
  const dep = await payload.findByID({ collection: 'launchpad-deployments', id: Number((await params).id), depth: 0, overrideAccess: true }).catch(() => null);
  if (!dep || !who.orgIds.includes(idOf(dep.organisation)) || !dep.providerRef) return notFound();

  // At most a few live streams per customer: each one polls the build server
  const release = acquireSlot(`lpstream:c${who.customerId}`, 4);
  if (!release) return new Response('Too many open log views. Close another tab and try again.', { status: 429 });
  const provider = getProvider();
  const ref = dep.providerRef;
  let since = Math.max(0, Number(new URL(req.url).searchParams.get('since')) || 0);
  const enc = new TextEncoder();
  const deadline = Date.now() + 4 * 60_000;

  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: string, data: unknown) => controller.enqueue(enc.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
      let current = dep;
      let lastStatus = '';
      try {
        while (!req.signal.aborted && Date.now() < deadline) {
          current = await syncDeployment(current);
          if (current.status !== lastStatus) {
            lastStatus = current.status;
            send('status', { status: current.status, errorSummary: current.errorSummary ?? null, errorHint: current.errorHint ?? null, durationSec: current.durationSec ?? null });
          }
          const chunk = await provider.getBuildLogs(ref, since);
          if (chunk.lines.length) { since = chunk.next; send('log', { lines: chunk.lines, next: chunk.next }); }
          if (isTerminal(current.status) && (chunk.done || current.status === 'cancelled' || current.status === 'superseded')) { send('end', { status: current.status }); break; }
          await new Promise((r) => setTimeout(r, 1200));
        }
      } catch (err) {
        console.error('[launchpad] log stream failed', err);
        send('error', { message: 'Lost connection to the build. Reconnecting…' });
      } finally {
        release();
        try { controller.close(); } catch { /* already closed by the client */ }
      }
    },
    cancel() { release(); },
  });
  return new Response(stream, { headers: { 'content-type': 'text/event-stream', 'cache-control': 'no-cache, no-transform', connection: 'keep-alive', 'x-accel-buffering': 'no' } });
}
