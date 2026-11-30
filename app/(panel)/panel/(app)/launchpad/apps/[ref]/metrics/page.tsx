import Link from 'next/link';
import { EmptyState, Section } from '@/components/panel/ui';
import { MetricsCharts } from '@/components/launchpad/Metrics';
import { loadApp } from '@/lib/launchpad/load';
import { getProvider } from '@/lib/launchpad/provider';
import s from '@/components/launchpad/portal.module.css';

const RANGES = [{ m: 60, label: '1 hour' }, { m: 360, label: '6 hours' }, { m: 1440, label: '24 hours' }];

export default async function AppMetrics({ params, searchParams }: { params: Promise<{ ref: string }>; searchParams: Promise<{ range?: string }> }) {
  const { ref } = await params;
  const { range } = await searchParams;
  const minutes = RANGES.find((r) => String(r.m) === range)?.m ?? 60;
  const { app } = await loadApp(ref);
  const metrics = app.providerRef ? await getProvider().getMetrics(app.providerRef, { minutes }) : null;
  return (
    <>
      <div className={s.rangeBar}>
        <span className="muted" style={{ fontSize: 14 }}>Resource use for {app.name}. Dashed lines are your plan’s limits.</span>
        <nav className={s.seg} aria-label="Time range">
          {RANGES.map((r) => <Link key={r.m} href={`?range=${r.m}`} aria-current={r.m === minutes ? 'true' : undefined} scroll={false}>{r.label}</Link>)}
        </nav>
      </div>
      {metrics && app.status !== 'created' ? (
        <MetricsCharts points={metrics.points} limits={metrics.limits} />
      ) : (
        <Section title="Metrics"><EmptyState icon="trend" title="No metrics yet" text={metrics === null && app.providerRef ? 'Metrics for this server aren’t available yet.' : 'Charts appear once the app has been deployed.'} /></Section>
      )}
    </>
  );
}
