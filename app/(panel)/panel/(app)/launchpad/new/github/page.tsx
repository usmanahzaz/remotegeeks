import { PageHead } from '@/components/panel/ui';
import { GithubWizard } from '@/components/launchpad/GithubWizard';
import { getPayloadClient, requirePanel } from '@/lib/panel/session';
import { requirePlan } from '@/lib/launchpad/gate';
import { githubConfigured } from '@/lib/launchpad/github';
import { appDomain } from '@/lib/launchpad/service';
import p from '@/components/panel/panel.module.css';

export const metadata = { title: 'Deploy from GitHub · Launchpad' };

const NOTICES: Record<string, string> = {
  connected: 'GitHub is connected. Pick a repository to deploy.',
  denied: 'GitHub didn’t confirm that your GitHub account can use that installation, so it wasn’t connected. Try again from this page.',
  expired: 'That GitHub sign-in took too long or came from another session. Please connect GitHub again.',
  requested: 'Your request was sent to the GitHub organisation’s owners. Once one of them approves it, connect GitHub here again.',
  error: 'Something went wrong connecting GitHub. Please try again.',
};

export default async function GithubDeployPage({ searchParams }: { searchParams: Promise<{ installation?: string; github?: string }> }) {
  const { customer, organisation, role } = await requirePanel();
  await requirePlan(organisation.id);
  const sp = await searchParams;
  const real = githubConfigured();
  const payload = await getPayloadClient();
  const [installs, projects] = await Promise.all([
    payload.find({ collection: 'launchpad-github-installations', where: { and: [{ organisation: { equals: organisation.id } }, { suspendedAt: { exists: false } }, ...(real ? [{ mock: { not_equals: true } }] : [])] }, limit: 20, depth: 0, user: customer, overrideAccess: false }),
    payload.find({ collection: 'launchpad-projects', where: { organisation: { equals: organisation.id } }, sort: 'name', limit: 100, depth: 0, user: customer, overrideAccess: false }),
  ]);
  const canManage = role === 'owner' || role === 'developer';
  return (
    <>
      <PageHead title="Deploy from GitHub" lead="Pick a repository, check the settings we detected, and deploy." />
      {canManage ? (
        <GithubWizard
          installations={installs.docs.map((i) => ({ id: i.id, login: i.accountLogin, mock: !!i.mock }))}
          projects={projects.docs.map((pr) => ({ id: pr.id, name: pr.name }))}
          demo={!real}
          initialInstall={Number(sp.installation) || null}
          notice={sp.github ? NOTICES[sp.github] ?? null : null}
          appDomain={appDomain()}
        />
      ) : (
        <div className={`${p.notice} ${p.noticeInfo}`}>Only account owners and developers can deploy apps. Ask one of them to add you as a developer.</div>
      )}
    </>
  );
}
