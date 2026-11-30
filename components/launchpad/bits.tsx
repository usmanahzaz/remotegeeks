import s from './portal.module.css';

/* Small server-safe pieces shared by the Launchpad portal pages. */

const LABEL: Record<string, string> = {
  created: 'New', queued: 'Queued', building: 'Building', deploying: 'Deploying', live: 'Live', failed: 'Failed',
  stopped: 'Stopped', cancelled: 'Cancelled', superseded: 'Replaced', suspended: 'Suspended',
};

export function LpStatus({ status, label }: { status: string; label?: string }) {
  return (
    <span className={`${s.status} ${s[`s_${status}`] ?? ''}`}>
      <span className={s.statusDot} aria-hidden="true" />
      {label ?? LABEL[status] ?? status}
    </span>
  );
}

export const appMark = (name: string) => name.replace(/[^a-z0-9]/gi, '').slice(0, 2).toUpperCase() || 'AP';

export function ago(iso?: string | null) {
  if (!iso) return '—';
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 45) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  return d < 30 ? `${d} day${d === 1 ? '' : 's'} ago` : new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

export const duration = (sec?: number | null) => (sec == null ? '—' : sec < 60 ? `${sec}s` : `${Math.floor(sec / 60)}m ${sec % 60}s`);

