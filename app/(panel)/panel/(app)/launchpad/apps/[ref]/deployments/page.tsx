import Link from 'next/link';
import { AutoRefresh } from '@/components/panel/AutoRefresh';
import { EmptyState, Section } from '@/components/panel/ui';
import { LpStatus, ago, duration } from '@/components/launchpad/bits';
import { DeploymentButtons } from '@/components/launchpad/AppControls';
import { getPayloadClient } from '@/lib/panel/session';
import { loadApp } from '@/lib/launchpad/load';
import { syncOrgDeployments } from '@/lib/launchpad/service';
import s from '@/components/launchpad/portal.module.css';

const TRIGGER: Record<string, string> = { user: 'by you', push: 'git push', ai: 'by the assistant', api: 'from your AI tool', rollback: 'rollback' };
const idOf = (v: unknown) => (typeof v === 'object' && v ? (v as { id: number }).id : (v as number));

export default async function Deployments({ params }: { params: Promise<{ ref: string }> }) {
  const { ref } = await params;
  const { app, customer, canManage } = await loadApp(ref);
  await syncOrgDeployments(typeof app.organisation === 'object' ? app.organisation.id : app.organisation);
  const payload = await getPayloadClient();
  const { docs } = await payload.find({ collection: 'launchpad-deployments', where: { app: { equals: app.id } }, sort: '-createdAt', limit: 50, depth: 0, user: customer, overrideAccess: false });
  const base = `/panel/launchpad/apps/${ref}`;
  // Re-read after the sync above: a deployment may have just gone live
  const fresh = await payload.findByID({ collection: 'launchpad-apps', id: app.id, depth: 0, overrideAccess: true });
  const currentId = fresh.currentDeployment ? idOf(fresh.currentDeployment) : null;

  return (
    <Section title="Deployments">
      <AutoRefresh active={docs.some((d) => ['queued', 'building', 'deploying'].includes(d.status))} every={3000} />
      {docs.length === 0 ? (
        <EmptyState icon="rocket" title="No deployments yet" text="Push to your branch or click Redeploy to start one." />
      ) : (
        <div>
          {docs.map((d) => (
            <div key={d.id} className={s.depRow}>
              <LpStatus status={d.status} />
              <span className={s.depMain}>
                <Link href={`${base}/deployments/${d.id}`}>{d.commitMessage || 'Deployment'}{d.id === currentId && <span className={s.current}>● Current</span>}</Link>
                <small>{d.commitSha && <span className={s.sha}>{d.commitSha}</span>} {d.branch} · {TRIGGER[d.trigger ?? 'user']} · {d.kind === 'preview' ? `preview #${d.prNumber}` : 'production'}</small>
              </span>
              <span className={s.depMeta}>{['queued', 'building', 'deploying'].includes(d.status) ? 'in progress' : duration(d.durationSec)}<br />{ago(d.createdAt)}</span>
              <DeploymentButtons appRef={ref} id={d.id} status={d.status} isCurrent={d.id === currentId} canManage={canManage} />
            </div>
          ))}
        </div>
      )}
    </Section>
  );
}
