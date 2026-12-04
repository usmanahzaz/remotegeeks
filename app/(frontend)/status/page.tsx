import type { Metadata } from 'next';
import Link from 'next/link';
import { systemStatus, type State } from '@/lib/status';
import s from './status.module.css';
import { pageMeta } from '@/lib/seo';

export const metadata: Metadata = pageMeta({ title: 'System Status', description: 'Whether RemoteGeeks is running normally right now: the portal, deployments, app servers, domains, email and payments.', path: '/status' });
export const dynamic = 'force-dynamic'; // the checks are cached for a minute in lib/status.ts; the page itself is never frozen at build time

const LABEL: Record<State, string> = { ok: 'Operational', degraded: 'Degraded', down: 'Down', unknown: 'Not checked' };
const HEADLINE: Record<State, { title: string; text: string }> = {
  ok: { title: 'All systems operational', text: 'Everything we check is answering normally.' },
  unknown: { title: 'All systems operational', text: 'Everything we check is answering normally.' },
  degraded: { title: 'Some systems are degraded', text: 'Part of the platform is slow or partly unavailable. Details are below.' },
  down: { title: 'We’re having a problem', text: 'Part of the platform is not responding. Our engineers are on it.' },
};

export default async function StatusPage() {
  const status = await systemStatus();
  const head = HEADLINE[status.overall];
  const at = new Date(status.checkedAt);
  return (
    <section className="section">
      <div className={`wrap ${s.wrap}`}>
        <span className="eyebrow">System status</span>
        <div className={`${s.banner} ${s[status.overall]}`} role="status">
          <span className={s.dot} aria-hidden="true" />
          <div>
            <h1>{head.title}</h1>
            <p>{head.text}{status.overall === 'ok' && status.checks.some((c) => c.state === 'unknown') ? ' Some checks aren’t connected here and are marked “Not checked”.' : ''}</p>
          </div>
        </div>

        <ul className={s.list}>
          {status.checks.map((c) => (
            <li key={c.key} className={s.row}>
              <div className={s.what}>
                <strong>{c.name}</strong>
                <span>{c.note ?? c.about}</span>
              </div>
              <span className={`${s.pill} ${s[c.state]}`}><span className={s.dot} aria-hidden="true" />{LABEL[c.state]}</span>
            </li>
          ))}
        </ul>

        <p className={s.foot}>
          Checked automatically at <time dateTime={status.checkedAt}>{at.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' })} UTC</time> on {at.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })}. Reload the page for a fresh check (at most one a minute).
          {' '}This page shows the platform as a whole; if your own app or mailbox has a problem while everything here is green, <Link href="/contact?topic=support" className="link-inline">contact support</Link>.
        </p>
      </div>
    </section>
  );
}
