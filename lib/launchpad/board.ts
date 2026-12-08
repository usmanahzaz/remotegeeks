import 'server-only';
import type { Customer } from '@/cms/payload-types';
import { getPayloadClient } from '@/lib/panel/session';
import { launchpadAppsOf } from './build-sites';

/** What the Launchpad board shows: projects, each with its apps as cards. */
export type BoardApp = { ref: string; name: string; status: string; host: string | null; framework: string | null; repo: string | null; branch: string | null; deployedAt: string | null; uploaded: boolean };
export type BoardProject = { id: number; name: string; apps: BoardApp[] };
export type BoardData = { projects: BoardProject[]; total: number; inProgress: boolean };

const idOf = (v: unknown) => (typeof v === 'object' && v ? (v as { id: number }).id : (v as number));

export async function loadBoard(organisationId: number, customer: Customer): Promise<BoardData> {
  const payload = await getPayloadClient();
  const [projects, apps] = await Promise.all([
    payload.find({ collection: 'launchpad-projects', where: { organisation: { equals: organisationId } }, sort: 'createdAt', limit: 100, depth: 0, user: customer, overrideAccess: false }),
    payload.find({ collection: 'launchpad-apps', where: launchpadAppsOf(organisationId), sort: 'createdAt', limit: 200, depth: 0, user: customer, overrideAccess: false }),
  ]);
  const card = (a: (typeof apps.docs)[number]): BoardApp => ({
    ref: a.ref, name: a.name, status: a.status, host: a.network?.defaultHost ?? null, framework: a.build?.framework ?? null,
    repo: a.source?.repo ?? null, branch: a.source?.branch ?? null, deployedAt: a.lastDeployedAt ?? null,
    uploaded: a.source?.kind === 'upload',
  });
  return {
    projects: projects.docs.map((p) => ({ id: p.id, name: p.name, apps: apps.docs.filter((a) => idOf(a.project) === p.id).map(card) })).filter((p) => p.apps.length > 0),
    total: apps.totalDocs,
    inProgress: apps.docs.some((a) => ['created', 'building', 'deploying'].includes(a.status)),
  };
}

/** Messages shown after coming back from GitHub. */
export const GITHUB_NOTICES: Record<string, string> = {
  connected: 'GitHub is connected. Pick a repository to deploy.',
  denied: 'GitHub didn’t confirm that your GitHub account can use that installation, so it wasn’t connected. Try again.',
  expired: 'That GitHub sign-in took too long or came from another session. Please connect GitHub again.',
  requested: 'Your request was sent to the GitHub organisation’s owners. Once one of them approves it, connect GitHub again.',
  error: 'Something went wrong connecting GitHub. Please try again.',
};
