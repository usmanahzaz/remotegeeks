import { getPayloadClient } from '@/lib/panel/session';
import { agentAuthorised, requestOrigin, desiredStorage, saveStorageReport, type StorageReport } from '@/lib/launchpad/storage';

export const dynamic = 'force-dynamic';

/**
 * Storage agent on each app server (see lib/launchpad/storage.ts and ops/launchpad-storage-agent).
 * GET: desired quotas and the resources of each account. POST: applied quotas and measured usage.
 * Authorization: Bearer <Google identity token of the app server> (see lib/launchpad/storage.ts).
 */
export async function GET(req: Request) {
  if (!(await agentAuthorised(req.headers.get('authorization'), requestOrigin(req)))) return new Response('Unauthorized', { status: 401 });
  return Response.json(await desiredStorage(await getPayloadClient()), { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(req: Request) {
  if (!(await agentAuthorised(req.headers.get('authorization'), requestOrigin(req)))) return new Response('Unauthorized', { status: 401 });
  let body: { accounts?: StorageReport[] };
  try { body = await req.json(); } catch { return new Response('Bad JSON', { status: 400 }); }
  if (!Array.isArray(body.accounts)) return new Response('accounts[] required', { status: 400 });
  const saved = await saveStorageReport(await getPayloadClient(), body.accounts);
  return Response.json({ ok: true, saved });
}
