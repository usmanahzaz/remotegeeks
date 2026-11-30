import { PageHead } from '@/components/panel/ui';
import { GithubWizard } from '@/components/launchpad/GithubWizard';
import { getPayloadClient, requirePanel } from '@/lib/panel/session';
import { githubConfigured } from '@/lib/launchpad/github';
import { appDomain } from '@/lib/launchpad/service';
import p from '@/components/panel/panel.module.css';

export const metadata = { title: 'Deploy from GitHub · Launchpad' };

export default async function GithubDeployPage() {
  const { customer, organisation, role } = await requirePanel();
  const payload = await getPayloadClient();
  const [installs, projects] = await Promise.all([
    payload.find({ collection: 'launchpad-github-installations', where: { and: [{ organisation: { equals: organisation.id } }, { suspendedAt: { exists: false } }] }, limit: 20, depth: 0, user: customer, overrideAccess: false }),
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
          demo={!githubConfigured()}
          appDomain={appDomain()}
        />
      ) : (
        <div className={`${p.notice} ${p.noticeInfo}`}>Only account owners and developers can deploy apps. Ask one of them to add you as a developer.</div>
      )}
    </>
  );
}
