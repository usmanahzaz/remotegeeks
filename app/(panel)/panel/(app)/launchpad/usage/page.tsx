import Link from 'next/link';
import { PageHead, Section } from '@/components/panel/ui';
import { LpStatus } from '@/components/launchpad/bits';
import { getPayloadClient, requirePanel } from '@/lib/panel/session';
import { getEntitlements } from '@/lib/launchpad/entitlements';
import { aiUsage } from '@/lib/launchpad/ai-actions';
import s from '@/components/launchpad/portal.module.css';
import { launchpadAppsOf } from '@/lib/launchpad/build-sites';

export const metadata = { title: 'Usage · Launchpad' };

function Meter({ label, used, max, unit = '' }: { label: string; used: number; max: number; unit?: string }) {
  const pct = max ? Math.min(100, Math.round((used / max) * 100)) : 0;
  return (
    <div className={`card ${s.usageItem}`}>
      <span>{label}</span>
      <strong>{used}{unit} <small>of {max}{unit}</small></strong>
      <div className={`${s.bar} ${pct >= 100 ? s.barFull : pct >= 80 ? s.barWarn : ''}`} role="meter" aria-valuemin={0} aria-valuemax={max} aria-valuenow={used} aria-label={label}><i style={{ width: `${pct}%` }} /></div>
    </div>
  );
}

export default async function LaunchpadUsage() {
  const { customer, organisation } = await requirePanel();
  const payload = await getPayloadClient();
  const [apps, dbs, domains, ent, ai] = await Promise.all([
    payload.find({ collection: 'launchpad-apps', where: launchpadAppsOf(organisation.id), sort: 'name', limit: 200, depth: 0, user: customer, overrideAccess: false }),
    payload.count({ collection: 'launchpad-databases', where: { organisation: { equals: organisation.id } }, user: customer, overrideAccess: false }),
    payload.count({ collection: 'launchpad-app-domains', where: { organisation: { equals: organisation.id } }, user: customer, overrideAccess: false }),
    getEntitlements(organisation.id),
    aiUsage(organisation.id),
  ]);
  return (
    <>
      <PageHead title="Usage" lead={`Your ${ent.plan}${ent.source === 'plan' ? ' plan' : ' allowance'}. Build minutes, bandwidth and assistant requests reset on the 1st of each month.`} />
      <div className={s.usage}>
        <Meter label="Apps" used={apps.totalDocs} max={ent.maxApps} />
        <Meter label="Databases" used={dbs.totalDocs} max={ent.maxDatabases} />
        <Meter label="Assistant requests this month" used={ai} max={ent.aiRequestsPerMonth} />
        <div className={`card ${s.usageItem}`}><span>Custom domains</span><strong>{domains.totalDocs}</strong><small>{ent.customDomains ? 'Included' : 'Paid plans only'}</small></div>
      </div>
      <Section title="Per app" delay={60}>
        {apps.docs.length === 0 ? <p className="muted" style={{ fontSize: 14, padding: '0 20px 20px' }}>No apps yet.</p> : (
          <div>
            {apps.docs.map((a) => (
              <div key={a.id} className={s.depRow} style={{ gridTemplateColumns: 'auto minmax(0, 1fr) auto' }}>
                <LpStatus status={a.status} />
                <span className={s.depMain}><Link href={`/panel/launchpad/apps/${a.ref}/usage`}>{a.name}</Link><small>{a.limits?.cpus ?? ent.cpus} vCPU · {a.limits?.memoryMb ?? ent.memoryMb} MB limit</small></span>
                <Link href={`/panel/launchpad/apps/${a.ref}/usage`} className="btn btn--light btn--sm">Details</Link>
              </div>
            ))}
          </div>
        )}
      </Section>
    </>
  );
}
