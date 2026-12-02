import { PageHead } from '@/components/panel/ui';
import { PromptDeploy } from '@/components/launchpad/PromptDeploy';
import { getPayloadClient, requirePanel } from '@/lib/panel/session';
import { requirePlan } from '@/lib/launchpad/gate';
import p from '@/components/panel/panel.module.css';

export const metadata = { title: 'Deploy with a prompt · Launchpad' };

export default async function PromptPage() {
  const { customer, organisation, role } = await requirePanel();
  await requirePlan(organisation.id);
  const payload = await getPayloadClient();
  const inst = await payload.count({ collection: 'launchpad-github-installations', where: { organisation: { equals: organisation.id } }, user: customer, overrideAccess: false });
  return (
    <>
      <PageHead title="Deploy with a prompt" lead="Say what you want in plain words. The assistant makes a plan; you review it and confirm." />
      {role === 'owner' || role === 'developer'
        ? <PromptDeploy connected={inst.totalDocs > 0} />
        : <div className={`${p.notice} ${p.noticeInfo}`}>Only account owners and developers can deploy apps.</div>}
    </>
  );
}
