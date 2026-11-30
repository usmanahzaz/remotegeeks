import { Section } from '@/components/panel/ui';
import { loadApp } from '@/lib/launchpad/load';
import { getProvider } from '@/lib/launchpad/provider';
import { getEntitlements } from '@/lib/launchpad/entitlements';
import { getPayloadClient } from '@/lib/panel/session';
import s from '@/components/launchpad/portal.module.css';

function Meter({ label, used, max, unit, note }: { label: string; used: number; max?: number; unit: string; note?: string }) {
  const pct = max ? Math.min(100, Math.round((used / max) * 100)) : 0;
  const fmt = (n: number) => (n >= 100 ? Math.round(n).toLocaleString('en-GB') : n.toFixed(1));
  return (
    <div className={`card ${s.usageItem}`}>
      <span>{label}</span>
      <strong>{fmt(used)} {unit}{max ? <small> of {fmt(max)} {unit}</small> : null}</strong>
      {max ? <div className={`${s.bar} ${pct >= 100 ? s.barFull : pct >= 80 ? s.barWarn : ''}`} role="meter" aria-valuemin={0} aria-valuemax={max} aria-valuenow={used} aria-label={label}><i style={{ width: `${pct}%` }} /></div> : null}
      {note && <small>{note}</small>}
    </div>
  );
}

export default async function AppUsage({ params }: { params: Promise<{ ref: string }> }) {
  const { ref } = await params;
  const { app, organisation } = await loadApp(ref);
  const ent = await getEntitlements(organisation.id);
  const now = new Date();
  const periodStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const hours = (now.getTime() - periodStart.getTime()) / 3_600_000;
  // Estimated from the last 24 hours of metrics until metering arrives with billing (milestone 4)
  const m = app.providerRef ? await getProvider().getMetrics(app.providerRef, { minutes: 1440 }) : null;
  const pts = m?.points ?? [];
  const avg = (f: (p: (typeof pts)[number]) => number) => (pts.length ? pts.reduce((a, p) => a + f(p), 0) / pts.length : 0);
  const cpuHours = (avg((p) => p.cpuPct) / 100) * hours;
  const ramGbHours = (avg((p) => p.memoryMb) / 1024) * hours;
  const perMinKb = avg((p) => p.netOutKb);
  const bandwidthGb = (perMinKb * 60 * hours) / 1024 / 1024;
  const payload = await getPayloadClient();
  const builds = await payload.find({ collection: 'launchpad-deployments', where: { and: [{ app: { equals: app.id } }, { createdAt: { greater_than_equal: periodStart.toISOString() } }] }, limit: 500, depth: 0, overrideAccess: true });
  const buildMinutes = builds.docs.reduce((a, d) => a + (d.durationSec ?? 0), 0) / 60;
  return (
    <Section title={`Usage since ${periodStart.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}`}>
      <div className={s.usage} style={{ padding: '0 20px' }}>
        <Meter label="Bandwidth (outgoing)" used={bandwidthGb} max={ent.bandwidthGb} unit="GB" />
        <Meter label="CPU time" used={cpuHours} unit="vCPU-hours" note={`Limit ${ent.cpus} vCPU at any moment`} />
        <Meter label="Memory" used={ramGbHours} unit="GB-hours" note={`Limit ${ent.memoryMb} MB at any moment`} />
        <Meter label="Build time" used={buildMinutes} unit="min" note={`${builds.totalDocs} deployment${builds.totalDocs === 1 ? '' : 's'}`} />
      </div>
      <p className="muted" style={{ fontSize: 13, padding: '16px 20px 20px' }}>Estimated from recent metrics. Exact metered usage and any overage appear on your bill once Launchpad plans open.</p>
    </Section>
  );
}
