import Link from 'next/link';
import type { ReactNode } from 'react';
import { Icon, type IconName } from '@/components/Icon';
import s from './panel.module.css';

/** Page title + one-line lead, with an optional main action on the right. */
export function PageHead({ title, lead, action }: { title: string; lead?: ReactNode; action?: ReactNode }) {
  return (
    <div className={`enter ${s.pageHead}`}>
      <div>
        <h1 className={s.pageTitle}>{title}</h1>
        {lead && <p className={s.pageLead}>{lead}</p>}
      </div>
      {action}
    </div>
  );
}

/** A card with a title row and content. */
export function Section({ title, more, children, delay = 0, className = '' }: { title: string; more?: { href: string; label: string }; children: ReactNode; delay?: number; className?: string }) {
  return (
    <section className={`card enter ${s.panelCard} ${className}`} style={{ ['--delay' as string]: `${delay}ms` }}>
      <div className={s.cardHead}>
        <span className={s.cardTitle}>{title}</span>
        {more && <Link href={more.href} className={s.linkMore}>{more.label}<Icon name="arrow" size={14} /></Link>}
      </div>
      {children}
    </section>
  );
}

/** What to show when a list is empty: what it is, and what to do next. */
export function EmptyState({ icon, title, text, children }: { icon: IconName; title: string; text: ReactNode; children?: ReactNode }) {
  return (
    <div className={s.empty}>
      <span className={`float ${s.emptyIcon}`}><Icon name={icon} size={20} stroke="var(--accent)" /></span>
      <strong style={{ fontWeight: 600 }}>{title}</strong>
      <p>{text}</p>
      {children && <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>{children}</div>}
    </div>
  );
}

/** "Opens soon" marker for actions whose milestone isn't built yet. */
export function SoonNote({ children }: { children: ReactNode }) {
  return <span className={s.soonNote}>{children}</span>;
}

export function Skel({ w = '100%', h = 14, r }: { w?: number | string; h?: number; r?: number }) {
  return <span className={s.skel} style={{ width: w, height: h, borderRadius: r }} />;
}

export const PRODUCT_LABEL: Record<string, string> = {
  domain: 'Domain',
  email: 'Premium Email',
  workspace: 'Google Workspace',
  web: 'Web Hosting',
  cloud: 'Cloud Hosting',
  launchpad: 'Launchpad',
};
export const PRODUCT_ICON: Record<string, IconName> = { domain: 'globe', email: 'mail', web: 'server', cloud: 'cloud', launchpad: 'rocket' };

export const formatDate = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';

/** "in 12 days", "tomorrow", "today", "3 days ago" */
export const relativeDays = (iso: string) => {
  const days = Math.round((new Date(iso).getTime() - Date.now()) / 86_400_000);
  if (days === 0) return 'today';
  if (days === 1) return 'tomorrow';
  if (days > 1) return `in ${days} days`;
  return `${-days} days ago`;
};
