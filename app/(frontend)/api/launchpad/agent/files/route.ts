import fs from 'fs';
import path from 'path';
import { agentAuthorised, requestOrigin } from '@/lib/launchpad/storage';

export const dynamic = 'force-dynamic';

const FILES = ['agent.py', 'launchpad-storage-agent.service', 'install-agent.sh', 'setup-disk.sh', 'README.md'];

/** The storage agent's files, for installing or updating it on an app server (Bearer: the app server's Google identity token). */
export async function GET(req: Request) {
  if (!(await agentAuthorised(req.headers.get('authorization'), requestOrigin(req)))) return new Response('Unauthorized', { status: 401 });
  const dir = path.join(process.cwd(), 'ops', 'launchpad-storage-agent');
  const files = Object.fromEntries(FILES.map((f) => [f, fs.readFileSync(path.join(dir, f), 'utf8')]));
  return Response.json({ files }, { headers: { 'Cache-Control': 'no-store' } });
}
