import Link from 'next/link';
import { cookies } from 'next/headers';
import { StatusPill } from '@/components/panel/StatusPill';
import { formatMoney } from '@/lib/billing/stripe';
import type { Plan } from '@/cms/payload-types';
import { Icon, type IconName } from '@/components/Icon';
import { Notice } from '@/components/panel/forms';
import { getPayloadClient, requirePanel } from '@/lib/panel/session';
import s from '@/components/panel/panel.module.css';

export const metadata = { title: 'Overview' };

const ACTIVITY: Record<string, string> = {
  'customer.signup': 'Account created',
  'customer.email_verified': 'Email confirmed',
  'auth.login': 'Signed in',
  'auth.logout': 'Signed out',
  'auth.password_changed': 'Password changed',
  'auth.password_reset': 'Password reset',
  'customers.update': 'Profile updated',
  'organisations.update': 'Organisation details updated',
  'organisations.create': 'Organisation created',
  'memberships.create': 'Joined organisation',
  'billing.checkout_started': 'Started an order',
  'billing.portal_opened': 'Opened billing settings',
  'billing.service_purchased': 'Ordered a service',
};

const timeAgo = (iso: string) => {
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
};

export default async function OverviewPage({ searchParams }: { searchParams: Promise<{ welcome?: string }> }) {
  const { welcome } = await searchParams;
  const { customer, organisation, role } = await requirePanel();
  const payload = await getPayloadClient();

  const { docs: events } = await payload.find({
    collection: 'audit-log',
    overrideAccess: true, // filtered to this customer below
    where: { or: [{ actorId: { equals: String(customer.id) }, actorType: { equals: 'customer' } }, { entity: { equals: 'organisations' }, entityId: { equals: String(organisation.id) } }] },
    sort: '-createdAt',
    limit: 6,
    depth: 0,
  });

  const [{ docs: services }, { docs: openInvoices }] = await Promise.all([
    payload.find({ collection: 'services', where: { organisation: { equals: organisation.id }, status: { not_equals: 'cancelled' } }, sort: '-createdAt', depth: 1, limit: 20, user: customer, overrideAccess: false }),
    role === 'owner' || role === 'billing'
      ? payload.find({ collection: 'invoices', where: { organisation: { equals: organisation.id }, status: { equals: 'open' } }, limit: 50, user: customer, overrideAccess: false })
      : Promise.resolve({ docs: [] as { amountDue?: number | null }[] }),
  ]);
  const balance = openInvoices.reduce((sum, i) => sum + (i.amountDue ?? 0), 0);
  const intent = (await cookies()).get('rg-intent')?.value;
  const intentPlan = intent?.startsWith('/panel/checkout') ? new URLSearchParams(intent.split('?')[1]).get('plan') : null;

  const hasBilling = !!(organisation.billingAddress?.line1 && organisation.billingAddress?.country);
  const steps: { title: string; text: string; done: boolean; href?: string; icon: IconName }[] = [
    { title: 'Create your account', text: 'Signed up and email confirmed.', done: true, icon: 'check' },
    { title: 'Add billing details', text: 'Address and tax ID appear on your invoices.', done: hasBilling, href: '/panel/settings#organisation', icon: 'briefcase' },
    { title: 'Order your first service', text: 'Pick a Web Hosting or Cloud Hosting plan.', done: services.length > 0, href: '/#pricing', icon: 'rocket' },
    { title: 'Invite your team', text: 'Add developers or a billing contact (coming soon).', done: false, icon: 'code' },
  ];
  const done = steps.filter((x) => x.done).length;
  const first = customer.name.split(' ')[0];

  return (
    <>
      {welcome === 'password-reset' && <Notice tone="ok">Your password has been changed and you&apos;re signed in.</Notice>}
      {intentPlan && services.length === 0 && (
        <div className={`enter ${s.intent}`}>
          <span style={{ fontSize: 15 }}>You were about to order a plan. Pick up where you left off?</span>
          <Link href={intent!} className="btn btn--accent btn--sm">Finish your order</Link>
        </div>
      )}
      <div className={`enter ${s.pageHead}`}>
        <div>
          <h1 className={s.pageTitle}>Good to see you, {first}.</h1>
          <p className={s.pageLead}>Here&apos;s everything running under {organisation.name}.</p>
        </div>
      </div>

      <div className={`reveal-stagger is-visible ${s.stats}`}>
        {[
          { label: 'Active services', value: String(services.length), sub: services.some((x) => x.status === 'provisioning') ? 'Some are still being set up' : 'Websites and cloud apps', icon: 'server' as IconName },
          { label: 'Open tickets', value: '0', sub: 'Support replies appear here', icon: 'headset' as IconName },
          { label: 'Balance due', value: role === 'owner' || role === 'billing' ? formatMoney(balance) : '—', sub: balance ? 'See Billing to pay' : 'You’re all paid up', icon: 'briefcase' as IconName },
        ].map((st) => (
          <div key={st.label} className={`card ${s.stat}`}>
            <span className={s.statLabel}><Icon name={st.icon} size={15} />{st.label}</span>
            <span className={s.statValue}>{st.value}</span>
            <span className={s.statSub}>{st.sub}</span>
          </div>
        ))}
      </div>

      <div className={s.grid2}>
        <section className={`card enter ${s.panelCard}`} style={{ ['--delay' as string]: '120ms' }}>
          <div className={s.cardHead}><span className={s.cardTitle}>Services</span></div>
          {services.length === 0 ? (
          <div className={s.empty}>
            <span className={`float ${s.emptyIcon}`}><Icon name="layers" size={20} stroke="var(--accent)" /></span>
            <strong style={{ fontWeight: 600 }}>No services yet</strong>
            <p>When you order Web Hosting or Cloud Hosting, your websites and apps show up here with their status and quick actions.</p>
            <Link href="/#pricing" className="btn btn--light btn--sm">Browse plans</Link>
          </div>
          ) : (
            <div className={s.rows}>
              {services.map((svc) => (
                <div key={svc.id} className={s.row}>
                  <span className="icon-tile icon-tile--accent"><Icon name={svc.product === 'web' ? 'globe' : 'cloud'} stroke="var(--accent)" /></span>
                  <span className={s.rowMain}>
                    <span className={s.rowTitle}>{svc.label}</span>
                    <span className={s.rowSub}>{svc.product === 'web' ? 'Web Hosting' : 'Cloud Hosting'} · {(svc.plan as Plan).name}{svc.status === 'provisioning' ? ' · we’ll email you when it’s ready' : ''}</span>
                  </span>
                  <StatusPill status={svc.status} />
                </div>
              ))}
            </div>
          )}
        </section>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <section className={`card enter ${s.panelCard}`} style={{ ['--delay' as string]: '180ms' }}>
            <div className={s.cardHead}>
              <span className={s.cardTitle}>Getting started</span>
              <span style={{ fontSize: 13, color: 'var(--muted)' }}>{done} of {steps.length}</span>
            </div>
            <div style={{ padding: '14px 20px 4px' }}>
              <div className={s.progress}><i style={{ width: `${(done / steps.length) * 100}%` }} /></div>
            </div>
            <div className={s.checklist}>
              {steps.map((st) => {
                const inner = (
                  <>
                    <span className={`${s.checkDot} ${st.done ? s.checkDone : ''}`}>{st.done && <Icon name="check" size={13} strokeWidth={2.6} />}</span>
                    <span className={`${s.checkText} ${st.done ? s.checkTextDone : ''}`}><span>{st.title}</span><span>{st.text}</span></span>
                  </>
                );
                return st.href && !st.done
                  ? <Link key={st.title} href={st.href} className={s.checkItem}>{inner}<Icon name="arrow" size={16} style={{ color: 'var(--faint)', marginTop: 3 }} /></Link>
                  : <div key={st.title} className={s.checkItem}>{inner}</div>;
              })}
            </div>
          </section>

          <section className={`card enter ${s.panelCard}`} style={{ ['--delay' as string]: '240ms' }}>
            <div className={s.cardHead}><span className={s.cardTitle}>Recent activity</span></div>
            {events.length === 0 ? (
              <div className={s.cardBody} style={{ fontSize: 14, color: 'var(--muted)' }}>Nothing yet.</div>
            ) : (
              <div className={s.activity}>
                {events.map((e) => (
                  <div key={e.id} className={s.activityItem}>
                    <span className={s.activityDot} style={{ background: e.action.startsWith('auth.login') ? 'var(--green)' : undefined }} />
                    <span>{ACTIVITY[e.action] ?? 'Account updated'}</span>
                    <time dateTime={e.createdAt}>{timeAgo(e.createdAt)}</time>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </>
  );
}
