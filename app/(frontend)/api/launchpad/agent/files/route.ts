import fs from 'fs';
import path from 'path';
import { agentAuthorised, requestOrigin } from '@/lib/launchpad/storage';

export const dynamic = 'force-dynamic';

const AGENTS: Record<string, { dir: string; files: string[] }> = {
  storage: { dir: 'launchpad-storage-agent', files: ['agent.py', 'launchpad-storage-agent.service', 'install-agent.sh', 'setup-disk.sh', 'README.md'] },
  backup: { dir: 'launchpad-backup-agent', files: ['agent.py', 'launchpad-backup-agent.service', 'install-agent.sh', 'README.md'] },
};

/** An agent's files (?agent=storage, the default, or ?agent=backup), for installing or updating it on an app server (Bearer: the app server's Google identity token). */
export async function GET(req: Request) {
  if (!(await agentAuthorised(req.headers.get('authorization'), requestOrigin(req)))) return new Response('Unauthorized', { status: 401 });
  const agent = AGENTS[new URL(req.url).searchParams.get('agent') ?? 'storage'];
  if (!agent) return new Response('Unknown agent', { status: 404 });
  const dir = path.join(process.cwd(), 'ops', agent.dir);
  const files = Object.fromEntries(agent.files.map((f) => [f, fs.readFileSync(path.join(dir, f), 'utf8')]));
  return Response.json({ files }, { headers: { 'Cache-Control': 'no-store' } });
}
