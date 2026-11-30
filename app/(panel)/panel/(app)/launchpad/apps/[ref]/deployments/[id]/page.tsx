import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Icon } from '@/components/Icon';
import { Section } from '@/components/panel/ui';
import { LpStatus, ago, duration } from '@/components/launchpad/bits';
import { DeploymentButtons, LiveBuildLog } from '@/components/launchpad/AppControls';
import { getPayloadClient } from '@/lib/panel/session';
import { loadApp } from '@/lib/launchpad/load';
import { syncDeployment } from '@/lib/launchpad/service';
import s from '@/components/launchpad/portal.module.css';

const idOf = (v: unknown) => (typeof v === 'object' && v ? (v as { id: number }).id : (v as number));

export default async function DeploymentDetail({ params }: { params: Promise<{ ref: string; id: string }> }) {
  const { ref, id } = await params;
  const { app, customer, canManage } = await loadApp(ref);
  const payload = await getPayloadClient();
  const found = await payload.findByID({ collection: 'launchpad-deployments', id: Number(id), depth: 0, user: customer, overrideAccess: false }).catch(() => null);
  if (!found || idOf(found.app) !== app.id) notFound();
  const dep = await syncDeployment(found);
  const isCurrent = app.currentDeployment ? idOf(app.currentDeployment) === dep.id : false;

  return (
    <>
      <Link href={`/panel/launchpad/apps/${ref}/deployments`} className="muted" style={{ fontSize: 14, display: 'inline-flex', alignItems: 'center', gap: 6 }}><Icon name="chevron" size={14} style={{ transform: 'rotate(180deg)' }} /> All deployments</Link>
      <Section title={dep.commitMessage || 'Deployment'}>
        <div className={s.facts}>
          <div className={s.fact}><span>Status</span><strong><LpStatus status={dep.status} />{isCurrent && <span className={s.current}>Current</span>}</strong></div>
          <div className={s.fact}><span>Commit</span><strong>{dep.commitSha ?? '—'}{dep.commitAuthor ? ` · ${dep.commitAuthor}` : ''}</strong></div>
          <div className={s.fact}><span>Branch</span><strong>{dep.branch ?? '—'}</strong></div>
          <div className={s.fact}><span>Started</span><strong>{ago(dep.startedAt)}</strong></div>
          <div className={s.fact}><span>Duration</span><strong>{duration(dep.durationSec)}</strong></div>
        </div>
        {dep.status === 'failed' && dep.errorSummary && (
          <div className={s.problem} role="alert" style={{ marginTop: 16 }}>
            <Icon name="close" size={16} />
            <div><p><strong>{dep.errorSummary}</strong></p>{dep.errorHint && <p>{dep.errorHint}</p>}</div>
          </div>
        )}
        <div style={{ padding: '16px 20px', display: 'flex', justifyContent: 'flex-end' }}>
          <DeploymentButtons appRef={ref} id={dep.id} status={dep.status} isCurrent={isCurrent} canManage={canManage} />
        </div>
        <div style={{ padding: '0 20px 20px' }}>
          <LiveBuildLog deploymentId={dep.id} initialStatus={dep.status} />
        </div>
      </Section>
    </>
  );
}
