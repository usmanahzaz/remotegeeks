import { getPayloadClient } from '@/lib/panel/session';
import { agentAuthorised, requestOrigin } from '@/lib/launchpad/storage';
import { agentSeen, desiredBackups, saveBackupList, saveJobUpdate, type ReportedSnapshot } from '@/lib/launchpad/backups';

export const dynamic = 'force-dynamic';

/**
 * Backup agent on each app server (see lib/launchpad/backups.ts and ops/launchpad-backup-agent).
 * GET: what to back up (accounts, their keys, apps and databases) and the restores waiting.
 * POST: { type: 'snapshots', org, app, snapshots[] } (the current list for one app) or { type: 'job', job, status, error? }.
 * Authorization: Bearer <Google identity token of the app server>, as for the storage agent.
 */
export async function GET(req: Request) {
  if (!(await agentAuthorised(req.headers.get('authorization'), requestOrigin(req)))) return new Response('Unauthorized', { status: 401 });
  const payload = await getPayloadClient();
  await agentSeen(payload);
  return Response.json(await desiredBackups(payload), { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(req: Request) {
  if (!(await agentAuthorised(req.headers.get('authorization'), requestOrigin(req)))) return new Response('Unauthorized', { status: 401 });
  let body: { type?: string; org?: number; app?: string; snapshots?: ReportedSnapshot[]; job?: number; status?: 'running' | 'done' | 'failed'; error?: string };
  try { body = await req.json(); } catch { return new Response('Bad JSON', { status: 400 }); }
  const payload = await getPayloadClient();
  if (body.type === 'snapshots' && Number.isInteger(body.org) && typeof body.app === 'string' && Array.isArray(body.snapshots)) {
    return Response.json({ ok: true, ...(await saveBackupList(payload, { org: body.org!, app: body.app, snapshots: body.snapshots })) });
  }
  if (body.type === 'job' && Number.isInteger(body.job) && typeof body.status === 'string') {
    return Response.json({ ok: await saveJobUpdate(payload, { job: body.job!, status: body.status, error: body.error }) });
  }
  return new Response('Unknown report', { status: 400 });
}
