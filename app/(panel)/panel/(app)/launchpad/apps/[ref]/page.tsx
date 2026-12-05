import { findTemplate } from '@/lib/launchpad/templates';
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
import { UploadVersion } from '@/components/launchpad/UploadVersion';
import { TemplateAccount } from '@/components/launchpad/TemplateAccount';
import { templateAdminLink } from '@/lib/launchpad/template-deploy';
import { providerName } from '@/lib/launchpad/provider';
import s from '@/components/launchpad/portal.module.css';
import p from '@/components/panel/panel.module.css';

export default async function AppOverview({ params, searchParams }: { params: Promise<{ ref: string }>; searchParams: Promise<{ needs?: string; left?: string; as?: string }> }) {
  const { ref } = await params;
  const needs = ((await searchParams).needs ?? '').split(',').map((k) => k.trim()).filter((k) => /^[A-Za-z_][A-Za-z0-9_]{0,80}$/.test(k)).slice(0, 12);
  const { app, customer, canManage } = await loadApp(ref);
  const payload = await getPayloadClient();
  const uploaded = app.source?.kind === 'upload';
  const template = app.source?.kind === 'template';
  const starter = uploaded && app.source?.template ? findTemplate(app.source.template) : null;
  // A ready-made app still needs its owner to create a login in the app itself: say so while it is new
  const admin = template && canManage ? await templateAdminLink(app) : null;
  const appLive = (app.status === 'live' || !!app.currentDeployment) && providerName() !== 'mock';
  // Older ready-made apps (no owner account made for them) still need their owner to finish the setup in the app itself
  const fresh = template && !admin?.account && Date.now() - new Date(app.createdAt).getTime() < 3 * 24 * 3600_000;
  const bundleId = uploaded && app.source?.bundle ? (typeof app.source.bundle === 'object' ? app.source.bundle.id : app.source.bundle) : null;
  const bundle = bundleId ? await payload.findByID({ collection: 'launchpad-bundles', id: bundleId, depth: 0, overrideAccess: true }).catch(() => null) : null;
  const builtAs = /^[\w .()+-]{2,30}$/.test((await searchParams).as ?? '') ? (await searchParams).as! : null;
  const left = ((await searchParams).left ?? '').split(',').map((k) => k.trim()).filter((k) => /^[\w./-]{1,80}$/.test(k)).slice(0, 5);
  const { docs } = await payload.find({ collection: 'launchpad-deployments', where: { app: { equals: app.id } }, sort: '-createdAt', limit: 1, depth: 0, user: customer, overrideAccess: false });
  const latest = docs[0] ? await syncDeployment(docs[0]) : null;
  const running = latest && ['queued', 'building', 'deploying'].includes(latest.status);
  const base = `/panel/launchpad/apps/${ref}`;

  return (
    <>
      {needs.length > 0 && (
        <div className={`${p.notice} ${p.noticeInfo}`} role="status"><Icon name="sliders" size={16} /><span>Your code expects {needs.length === 1 ? 'a variable' : 'these variables'} we couldn’t fill in: <strong>{needs.join(', ')}</strong>. If the app doesn’t start, <Link href={`${base}/variables`} className="link-inline">add {needs.length === 1 ? 'it' : 'them'} under Variables</Link> and redeploy.</span></div>
      )}
      {left.length > 0 && (
        <div className={`${p.notice} ${p.noticeInfo}`} role="status"><Icon name="lock" size={16} /><span>We didn’t upload <strong>{left.join(', ')}</strong>: secrets don’t belong in the build. <Link href={`${base}/variables`} className="link-inline">Add those values under Variables</Link> and redeploy.</span></div>
      )}
      {builtAs && (
        <div className={`${p.notice} ${p.noticeInfo}`} role="status"><Icon name="box" size={16} /><span>Your zip has its own Dockerfile, which uploads can’t use, so we built it as a <strong>{builtAs}</strong> app with the settings we detected. If it needs that Dockerfile, deploy it from GitHub; otherwise check the commands under <Link href={`${base}/settings`} className="link-inline">Settings</Link>.</span></div>
      )}
      {fresh && canManage && (
        <div className={`${p.notice} ${p.noticeInfo}`} role="status"><Icon name="rocket" size={16} /><span><strong>One step left.</strong> When the deployment is live, use the <strong>{app.build?.framework ?? 'app'} admin</strong> button above to name your site and create your login. Until you do, nobody else can: the setup only opens from that button.</span></div>
      )}
      {uploaded && canManage && <UploadVersion appRef={ref} version={bundle?.version ?? null} starter={starter ? { name: starter.name, href: `/api/launchpad/templates/${starter.slug}` } : null} />}
      {canManage && !running && (await needsRedeploy(app)) && <RedeployBanner appRef={ref} />}
      {admin?.account && (
        <Section title={`${app.build?.framework ?? 'App'} login`}>
          <TemplateAccount appRef={ref} name={app.build?.framework ?? 'App'} href={admin.href} user={admin.account.user} email={admin.account.email} signInUrl={admin.account.signInUrl} passwordKey={admin.account.passwordKey} note={admin.account.note} live={appLive} />
        </Section>
      )}
      <Section title="App">
        <div className={s.facts}>
          <div className={s.fact}><span>Framework</span><strong>{app.build?.framework ?? '—'}</strong></div>
          <div className={s.fact}><span>Source</span><strong title={app.source?.repo ?? ''}>{uploaded ? `Uploaded files${bundle ? ` · ${bundle.fileCount ?? 0} files` : ''}` : template ? 'RemoteGeeks template' : app.source?.repo ?? app.source?.image ?? '—'}</strong></div>
          <div className={s.fact}><span>{uploaded ? 'Version' : template ? 'Updates' : 'Branch'}</span><strong>{uploaded ? (bundle ? `Version ${bundle.version}` : '—') : template ? 'When you redeploy' : <>{app.source?.branch ?? '—'}{app.autoDeploy ? ' · auto-deploy' : ''}</>}</strong></div>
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
