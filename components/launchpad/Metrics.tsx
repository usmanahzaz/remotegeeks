import type { MetricPoint } from '@/lib/launchpad/provider/types';
import s from './portal.module.css';

/* Small server-rendered SVG charts for the Metrics tab (no chart library needed). */

type Series = { label: string; values: number[]; color: string };

function Chart({ title, unit, series, at, max, limitLabel }: { title: string; unit: string; series: Series[]; at: string[]; max?: number; limitLabel?: string }) {
  const W = 560, H = 150, P = 4;
  const peak = Math.max(1, max ?? 0, ...series.flatMap((x) => x.values));
  const top = max ?? peak * 1.15;
  const x = (i: number, n: number) => P + (i / Math.max(1, n - 1)) * (W - P * 2);
  const y = (v: number) => H - P - (v / top) * (H - P * 2);
  const last = series.map((x) => x.values[x.values.length - 1] ?? 0);
  const fmt = (v: number) => (v >= 100 ? Math.round(v).toLocaleString('en-GB') : v.toFixed(1));
  const t0 = at[0] ? new Date(at[0]) : null;
  const t1 = at[at.length - 1] ? new Date(at[at.length - 1]) : null;
  const time = (d: Date | null) => (d ? d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : '');
  return (
    <figure className={`card ${s.chart}`}>
      <figcaption className={s.chartHead}>
        <span>{title}</span>
        <strong>{series.map((sr, i) => <span key={sr.label} style={{ color: series.length > 1 ? sr.color : undefined }}>{series.length > 1 ? `${sr.label} ` : ''}{fmt(last[i])} {unit}{i < series.length - 1 ? ' · ' : ''}</span>)}</strong>
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} className={s.chartSvg} role="img" aria-label={`${title}: currently ${series.map((sr, i) => `${sr.label} ${fmt(last[i])} ${unit}`).join(', ')}${max ? `, limit ${max} ${unit}` : ''}`} preserveAspectRatio="none">
        {[0.25, 0.5, 0.75].map((f) => <line key={f} x1={0} x2={W} y1={H * f} y2={H * f} stroke="var(--line)" strokeWidth={1} vectorEffect="non-scaling-stroke" />)}
        {max != null && <line x1={0} x2={W} y1={y(max)} y2={y(max)} stroke="#b3402a" strokeDasharray="4 4" strokeWidth={1} vectorEffect="non-scaling-stroke" />}
        {series.map((sr) => {
          const pts = sr.values.map((v, i) => `${x(i, sr.values.length).toFixed(1)},${y(v).toFixed(1)}`);
          return (
            <g key={sr.label}>
              {series.length === 1 && <polygon points={`${P},${H - P} ${pts.join(' ')} ${W - P},${H - P}`} fill={sr.color} opacity={0.08} />}
              <polyline points={pts.join(' ')} fill="none" stroke={sr.color} strokeWidth={1.6} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
            </g>
          );
        })}
      </svg>
      <div className={s.chartFoot}><span>{time(t0)}</span>{limitLabel && <span style={{ color: '#b3402a' }}>– – {limitLabel}</span>}<span>{time(t1)}</span></div>
    </figure>
  );
}

export function MetricsCharts({ points, limits }: { points: MetricPoint[]; limits: { cpus: number; memoryMb: number } }) {
  const at = points.map((p) => p.at);
  return (
    <div className={s.charts}>
      <Chart title="CPU" unit="%" at={at} max={Math.round(limits.cpus * 100)} limitLabel={`plan limit ${limits.cpus} vCPU`} series={[{ label: 'CPU', values: points.map((p) => p.cpuPct), color: 'var(--ink)' }]} />
      <Chart title="Memory" unit="MB" at={at} max={limits.memoryMb} limitLabel={`plan limit ${limits.memoryMb} MB`} series={[{ label: 'Memory', values: points.map((p) => p.memoryMb), color: 'var(--accent)' }]} />
      <Chart title="Network" unit="KB/min" at={at} series={[{ label: 'In', values: points.map((p) => p.netInKb), color: '#36618c' }, { label: 'Out', values: points.map((p) => p.netOutKb), color: 'var(--green)' }]} />
      <Chart title="Disk" unit="MB" at={at} series={[{ label: 'Disk', values: points.map((p) => p.diskMb), color: 'var(--muted)' }]} />
    </div>
  );
}
