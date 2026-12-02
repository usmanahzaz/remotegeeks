import Link from 'next/link';
import { Icon } from '@/components/Icon';
import { AutoRefresh } from '@/components/panel/AutoRefresh';
import { EmptyState, PageHead } from '@/components/panel/ui';
import { LpStatus, ago, appMark } from '@/components/launchpad/bits';
import { getPayloadClient, requirePanel } from '@/lib/panel/session';
import { getEntitlements } from '@/lib/launchpad/entitlements';
import { storageFor } from '@/lib/launchpad/storage';
import { providerName } from '@/lib/launchpad/provider';
import { syncOrgDeployments } from '@/lib/launchpad/service';
import s from '@/components/launchpad/portal.module.css';
import p from '@/components/panel/panel.module.css';

export const metadata = { title: 'Launchpad' };

const idOf = (v: unknown) => (typeof v === 'object' && v ? (v as { id: number }).id : (v as number));

function Meter({ used, max, label, unit = '' }: { used: number; max: number; label: string; unit?: string }) {
  const pct = max > 0 ? Math.min(100, Math.round((used / max) * 100)) : 0;
  return (
    <div className={`card ${s.usageItem}`}>
      <span>{label}</span>
      <strong>{used}{unit} <small>of {max}{unit}</small></strong>
      <div className={`${s.bar} ${pct >= 100 ? s.barFull : pct >= 80 ? s.barWarn : ''}`} role="meter" aria-valuemin={0} aria-valuemax={max} aria-valuenow={used} aria-label={label}><i style={{ width: `${pct}%` }} /></div>
    </div>
  );
}

export default async function LaunchpadHome() {
  const { customer, organisation, role } = await requirePanel();
  await syncOrgDeployments(organisation.id);
  const payload = await getPayloadClient();
  const [projects, apps, dbs, ent, disk] = await Promise.all([
    payload.find({ collection: 'launchpad-projects', where: { organisation: { equals: organisation.id } }, sort: 'name', limit: 100, depth: 0, user: customer, overrideAccess: false }),
    payload.find({ collection: 'launchpad-apps', where: { organisation: { equals: organisation.id } }, sort: '-updatedAt', limit: 200, depth: 0, user: customer, overrideAccess: false }),
    payload.count({ collection: 'launchpad-databases', where: { organisation: { equals: organisation.id } }, user: customer, overrideAccess: false }),
    getEntitlements(organisation.id),
    storageFor(payload, organisation.id),
  ]);
  const usedGb = Math.round(((disk?.usedBytes ?? 0) / 1024 ** 3) * 10) / 10;
  const canManage = role === 'owner' || role === 'developer';
  const inProgress = apps.docs.some((a) => ['created', 'building', 'deploying'].includes(a.status));
  const live = apps.docs.filter((a) => a.status === 'live').length;
  const failed = apps.docs.filter((a) => a.status === 'failed').length;
  const newBtn = canManage ? <Link href="/panel/launchpad/new" className="btn btn--dark btn--sm"><Icon name="plus" size={15} /> New deployment</Link> : undefined;

  return (
    <>
      <AutoRefresh active={inProgress} every={4000} />
      <PageHead
        title="Launchpad"
        lead={apps.totalDocs ? `${apps.totalDocs} app${apps.totalDocs === 1 ? '' : 's'} · ${live} live${failed ? ` · ${failed} need${failed === 1 ? 's' : ''} attention` : ''}` : 'Deploy apps from GitHub, your AI tool or a prompt.'}
        action={newBtn}
      />

      {providerName() === 'mock' && (
        <div className={`${p.notice} ${p.noticeInfo}`}><Icon name="sparkle" size={16} /><span><strong>Preview mode.</strong> Deployments are simulated with demo repositories while Launchpad’s servers are being set up. Everything else works as it will for real.</span></div>
      )}

      <div className={s.usage}>
        <Meter label="Apps" used={apps.totalDocs} max={ent.maxApps} />
        <Meter label="Databases" used={dbs.totalDocs} max={ent.maxDatabases} />
        <Meter label="Disk space" used={usedGb} max={ent.storageGb} unit=" GB" />
        <div className={`card ${s.usageItem}`}>
          <span>Each app gets</span>
          <strong>{ent.memoryMb >= 1024 ? `${ent.memoryMb / 1024} GB` : `${ent.memoryMb} MB`} <small>· {ent.cpus} vCPU</small></strong>
          <small>{ent.plan}{ent.source === 'plan' ? ' plan' : ' allowance'} · <Link href="/panel/launchpad/plans" className="link-inline">{ent.source === 'plan' ? 'Change plan' : 'See plans'}</Link></small>
        </div>
      </div>

      {apps.totalDocs === 0 ? (
        <section className={`card enter ${p.panelCard}`}>
          <EmptyState icon="rocket" title="Deploy your first app" text="Connect a GitHub repository and we’ll detect the framework, build it and give you a live HTTPS address in about a minute.">
            {canManage ? <Link href="/panel/launchpad/new/github" className="btn btn--dark btn--sm">Deploy from GitHub</Link> : <span className="muted">Ask an account owner or developer to deploy.</span>}
            <Link href="/launchpad" className="btn btn--light btn--sm">How Launchpad works</Link>
          </EmptyState>
        </section>
      ) : (
        projects.docs.map((proj) => {
          const list = apps.docs.filter((a) => idOf(a.project) === proj.id);
          if (!list.length) return null;
          return (
            <section key={proj.id} className={`enter ${s.project}`}>
              <div className={s.projectHead}>
                <h2><Icon name="layers" size={16} stroke="var(--muted)" />{proj.name} <small>{list.length} app{list.length === 1 ? '' : 's'}</small></h2>
              </div>
              <div className={s.apps}>
                {list.map((a) => (
                  <Link key={a.id} href={`/panel/launchpad/apps/${a.ref}`} className={s.appCard}>
                    <span className={s.appTop}>
                      <span className={s.appName}><span className={s.mark} aria-hidden="true">{appMark(a.name)}</span><strong>{a.name}</strong></span>
                      <LpStatus status={a.status} />
                    </span>
                    <span className={s.appUrl}>{a.network?.defaultHost}</span>
                    <span className={s.appMeta}>
                      <span><Icon name="code" size={13} />{a.build?.framework ?? 'App'}</span>
                      {a.source?.repo && <span><Icon name="branch" size={13} />{a.source.branch}</span>}
                      <span><Icon name="rocket" size={13} />{a.lastDeployedAt ? `Deployed ${ago(a.lastDeployedAt)}` : 'Not live yet'}</span>
                    </span>
                  </Link>
                ))}
              </div>
            </section>
          );
        })
      )}
    </>
  );
}
