import Link from 'next/link';
import { Icon } from '@/components/Icon';
import { Section } from '@/components/panel/ui';
import { LpStatus, ago, duration } from '@/components/launchpad/bits';
import { LiveBuildLog } from '@/components/launchpad/AppControls';
import { getPayloadClient } from '@/lib/panel/session';
import { loadApp } from '@/lib/launchpad/load';
import { syncDeployment } from '@/lib/launchpad/service';
import { needsRedeploy } from '@/lib/launchpad/manage';
import { RedeployBanner } from '@/components/launchpad/DomainsPanel';
import s from '@/components/launchpad/portal.module.css';

export default async function AppOverview({ params }: { params: Promise<{ ref: string }> }) {
  const { ref } = await params;
  const { app, customer, canManage } = await loadApp(ref);
  const payload = await getPayloadClient();
  const { docs } = await payload.find({ collection: 'launchpad-deployments', where: { app: { equals: app.id } }, sort: '-createdAt', limit: 1, depth: 0, user: customer, overrideAccess: false });
  const latest = docs[0] ? await syncDeployment(docs[0]) : null;
  const running = latest && ['queued', 'building', 'deploying'].includes(latest.status);
  const base = `/panel/launchpad/apps/${ref}`;

  return (
    <>
      {canManage && !running && (await needsRedeploy(app)) && <RedeployBanner appRef={ref} />}
      <Section title="App">
        <div className={s.facts}>
          <div className={s.fact}><span>Framework</span><strong>{app.build?.framework ?? '—'}</strong></div>
          <div className={s.fact}><span>Source</span><strong title={app.source?.repo ?? ''}>{app.source?.repo ?? app.source?.image ?? '—'}</strong></div>
          <div className={s.fact}><span>Branch</span><strong>{app.source?.branch ?? '—'}{app.autoDeploy ? ' · auto-deploy' : ''}</strong></div>
          <div className={s.fact}><span>Port</span><strong>{app.network?.port ?? '—'}</strong></div>
          <div className={s.fact}><span>Resources</span><strong>{app.limits?.cpus ?? 0.5} vCPU · {app.limits?.memoryMb ?? 512} MB</strong></div>
          <div className={s.fact}><span>Last deployed</span><strong>{ago(app.lastDeployedAt)}</strong></div>
        </div>
      </Section>

      {latest && (
        <Section title={running ? 'Deploying now' : 'Latest deployment'} more={{ href: `${base}/deployments`, label: 'All deployments' }} delay={60}>
          <div className={s.depRow} style={{ borderBottom: '1px solid var(--line)' }}>
            <LpStatus status={latest.status} />
            <span className={s.depMain}>
              <Link href={`${base}/deployments/${latest.id}`}>{latest.commitMessage || 'Deployment'}</Link>
              <small>{latest.commitSha && <span className={s.sha}>{latest.commitSha}</span>} {latest.branch} · {latest.trigger === 'rollback' ? 'rollback' : `by ${latest.trigger === 'user' ? 'you' : latest.trigger}`}</small>
            </span>
            <span className={s.depMeta}>{running ? 'in progress' : duration(latest.durationSec)}<br />{ago(latest.createdAt)}</span>
            <span />
          </div>
          {latest.status === 'failed' && latest.errorSummary && (
            <div className={s.problem} role="alert" style={{ marginTop: 16 }}>
              <Icon name="close" size={16} />
              <div><p><strong>{latest.errorSummary}</strong></p>{latest.errorHint && <p>{latest.errorHint}</p>}{app.currentDeployment && <p>Your previous version is still live.</p>}</div>
            </div>
          )}
          <div style={{ padding: '16px 20px 20px' }}>
            <LiveBuildLog key={latest.id} deploymentId={latest.id} initialStatus={latest.status} />
          </div>
        </Section>
      )}
    </>
  );
}
