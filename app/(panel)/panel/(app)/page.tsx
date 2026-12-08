import Link from 'next/link';
import { cookies } from 'next/headers';
import { StatusPill } from '@/components/panel/StatusPill';
import { formatMoney } from '@/lib/billing/stripe';
import { Icon, type IconName } from '@/components/Icon';
import { Notice } from '@/components/panel/forms';
import { EmptyState, PageHead, PRODUCT_ICON, PRODUCT_LABEL, Section, formatDate, relativeDays } from '@/components/panel/ui';
import { getPayloadClient, requirePanel } from '@/lib/panel/session';
import { launchpadVisible } from '@/lib/launchpad/visibility';
import { LpStatus } from '@/components/launchpad/bits';
import s from '@/components/panel/panel.module.css';
import { launchpadAppsOf } from '@/lib/launchpad/build-sites';

export const metadata = { title: 'Overview' };

type Attention = { tone: 'warn' | 'bad' | 'info'; icon: IconName; title: string; text: string; href: string };

export default async function OverviewPage({ searchParams }: { searchParams: Promise<{ welcome?: string }> }) {
  const { welcome } = await searchParams;
  const { customer, organisation, role } = await requirePanel();
  const canPay = role === 'owner' || role === 'billing';
  const payload = await getPayloadClient();

  const [{ docs: services }, { docs: openInvoices }] = await Promise.all([
    payload.find({ collection: 'services', where: { organisation: { equals: organisation.id }, status: { not_equals: 'cancelled' } }, sort: 'currentPeriodEnd', depth: 0, limit: 100, user: customer, overrideAccess: false }),
    canPay
      ? payload.find({ collection: 'invoices', where: { organisation: { equals: organisation.id }, status: { equals: 'open' } }, limit: 50, user: customer, overrideAccess: false })
      : Promise.resolve({ docs: [] as { amountDue?: number | null }[] }),
  ]);

  const byProduct = (p: string) => services.filter((x) => (x.product as string) === p);
  const domains = byProduct('domain');
  const email = byProduct('email');
  const balance = openInvoices.reduce((sum, i) => sum + (i.amountDue ?? 0), 0);
  const in60 = Date.now() + 60 * 86_400_000;
  const renewals = services.filter((x) => x.currentPeriodEnd && new Date(x.currentPeriodEnd).getTime() < in60).slice(0, 5);

  const intent = (await cookies()).get('rg-intent')?.value;
  const intentPlan = intent?.startsWith('/panel/checkout') ? new URLSearchParams(intent.split('?')[1]).get('plan') : null;
  const hasBilling = !!(organisation.billingAddress?.line1 && organisation.billingAddress?.country);

  // Everything the customer should act on, most urgent first
  const attention: Attention[] = [];
  if (balance > 0) attention.push({ tone: 'bad', icon: 'briefcase', title: `${formatMoney(balance)} to pay`, text: `${openInvoices.length} open invoice${openInvoices.length > 1 ? 's' : ''}. Pay now to keep your services running.`, href: '/panel/billing' });
  for (const x of services) {
    if (x.status === 'past_due' || x.status === 'suspended') attention.push({ tone: 'bad', icon: PRODUCT_ICON[x.product] ?? 'layers', title: `${x.label} is ${x.status === 'suspended' ? 'suspended' : 'overdue'}`, text: 'Update your payment details to bring it back.', href: '/panel/billing' });
    else if (x.status === 'failed') attention.push({ tone: 'warn', icon: PRODUCT_ICON[x.product] ?? 'layers', title: `We hit a problem setting up ${x.label}`, text: 'Our team has been told and is on it. No action needed.', href: '/panel/services' });
    else if (x.cancelAtPeriodEnd && x.currentPeriodEnd && new Date(x.currentPeriodEnd).getTime() < Date.now() + 30 * 86_400_000)
      attention.push({ tone: 'warn', icon: PRODUCT_ICON[x.product] ?? 'layers', title: `${x.label} ends ${relativeDays(x.currentPeriodEnd)}`, text: 'Auto-renew is off. Turn it on to keep it.', href: '/panel/services' });
  }
  const { docs: unpaidOrders } = canPay ? await payload.find({ collection: 'orders', where: { organisation: { equals: organisation.id }, status: { equals: 'awaiting_payment' } }, limit: 10, depth: 0, overrideAccess: true }) : { docs: [] };
  for (const o of unpaidOrders) attention.unshift({ tone: 'bad', icon: 'briefcase', title: `Order ${o.reference} is waiting for payment`, text: o.staffNotes?.includes('renewal') ? 'We couldn’t charge your saved card for a renewal. Pay now to keep your service.' : 'Finish paying to start setting it up.', href: `/panel/orders/${o.reference}` });
  if (canPay && !hasBilling) attention.push({ tone: 'info', icon: 'file', title: 'Add your billing details', text: 'Your address and tax ID appear on invoices.', href: '/panel/settings#organisation' });

  const { docs: tickets } = await payload.find({ collection: 'tickets', where: { organisation: { equals: organisation.id }, status: { not_equals: 'closed' } }, limit: 50, depth: 0, overrideAccess: true });
  for (const tk of tickets.filter((x) => x.status === 'waiting_customer')) attention.push({ tone: 'warn', icon: 'headset', title: `We replied to “${tk.subject}”`, text: `Ticket ${tk.reference} is waiting for your answer.`, href: `/panel/support/${tk.reference}` });
  // Launchpad summary (only where customers can see Launchpad)
  const showLaunchpad = await launchpadVisible();
  const lpApps = showLaunchpad ? (await payload.find({ collection: 'launchpad-apps', where: launchpadAppsOf(organisation.id), sort: '-updatedAt', limit: 50, depth: 0, user: customer, overrideAccess: false })).docs : [];
  const lpLive = lpApps.filter((a) => a.status === 'live').length;
  const lpFailed = lpApps.filter((a) => a.status === 'failed').length;

  const tiles = [
    { label: 'Domains', value: domains.length, sub: domains.length ? `${domains.filter((d) => d.status === 'active').length} active` : 'Search for your name', href: '/panel/domains', icon: 'globe' as IconName },
    { label: 'Premium Email', value: email.length, sub: email.length ? 'Plans on your domains' : 'Email on your own domain', href: '/panel/email', icon: 'mail' as IconName },
    { label: 'Support tickets', value: tickets.length, sub: tickets.length ? `${tickets.filter((x) => x.status === 'waiting_customer').length} need your reply` : 'No open tickets', href: '/panel/support', icon: 'headset' as IconName },
  ];

  return (
    <>
      {welcome === 'password-reset' && <Notice tone="ok">Your password has been changed and you&apos;re signed in.</Notice>}
      {welcome === 'new' && <Notice tone="ok">Welcome to RemoteGeeks. Your account is ready.</Notice>}
      {intentPlan && services.length === 0 && (
        <div className={`enter ${s.intent}`}>
          <span style={{ fontSize: 15 }}>You were about to place an order. Pick up where you left off?</span>
          <Link href={intent!} className="btn btn--accent btn--sm">Finish your order</Link>
        </div>
      )}

      <PageHead title={`Good to see you, ${customer.name.split(' ')[0]}.`} lead={`Everything under ${organisation.name}, at a glance.`} />

      <Section title="Needs attention" delay={60}>
        {attention.length === 0 ? (
          <div className={s.allGood}>
            <span><Icon name="check" size={16} strokeWidth={2.4} /></span>
            Nothing needs you right now. We&apos;ll flag renewals, payments and setup steps here.
          </div>
        ) : (
          <div className={s.attention}>
            {attention.map((a) => (
              <Link key={a.title} href={a.href} className={s.attentionItem}>
                <span className={`${s.attentionIcon} ${s[`attention_${a.tone}`]}`}><Icon name={a.icon} size={16} /></span>
                <span className={s.rowMain}><span className={s.rowTitle} style={{ fontSize: 14 }}>{a.title}</span><span className={s.rowSub}>{a.text}</span></span>
                <Icon name="arrow" size={16} style={{ color: 'var(--faint)' }} />
              </Link>
            ))}
          </div>
        )}
      </Section>

      <div className={`reveal-stagger is-visible ${s.tiles}`}>
        {tiles.map((t) => (
          <Link key={t.label} href={t.href} className={`card card--hover ${s.tile}`}>
            <span className={s.tileTop}>
              <span className="icon-tile icon-tile--accent icon-tile--md"><Icon name={t.icon} size={16} stroke="var(--accent)" /></span>
              <Icon name="arrow" size={16} style={{ color: 'var(--faint)' }} />
            </span>
            <span>
              <span className={s.tileValue}>{t.value}</span>
              <span className={s.tileLabel} style={{ display: 'block', marginTop: 6 }}>{t.label}</span>
              <span className={s.tileSub}>{t.sub}</span>
            </span>
          </Link>
        ))}
      </div>

      {showLaunchpad && (
        <Section title="Launchpad" more={{ href: '/panel/launchpad', label: lpApps.length ? 'All apps' : 'Open Launchpad' }} delay={150}>
          {lpApps.length === 0 ? (
            <EmptyState icon="rocket" title="Host your apps with Launchpad" text="Deploy from GitHub, your AI coding tool or a prompt, and get a live HTTPS address in about a minute.">
              <Link href="/panel/launchpad/new" className="btn btn--light btn--sm">Deploy an app</Link>
            </EmptyState>
          ) : (
            <div className={s.rows}>
              <div className={s.row} style={{ background: 'var(--bg)' }}>
                <span className={s.rowMain}><span className={s.rowTitle}>{lpApps.length} app{lpApps.length === 1 ? '' : 's'} · {lpLive} live{lpFailed ? ` · ${lpFailed} failed` : ''}</span><span className={s.rowSub}>Usage and limits are on the Launchpad page.</span></span>
              </div>
              {lpApps.slice(0, 4).map((a) => (
                <Link key={a.id} href={`/panel/launchpad/apps/${a.ref}`} className={s.row}>
                  <span className="icon-tile icon-tile--accent"><Icon name="rocket" stroke="var(--accent)" /></span>
                  <span className={s.rowMain}><span className={s.rowTitle}>{a.name}</span><span className={s.rowSub}>{a.network?.defaultHost}</span></span>
                  <LpStatus status={a.status} />
                </Link>
              ))}
            </div>
          )}
        </Section>
      )}

      <div className={s.grid2}>
        <Section title="Upcoming renewals" more={services.length ? { href: '/panel/services', label: 'All services' } : undefined} delay={180}>
          {renewals.length === 0 ? (
            <EmptyState icon="layers" title={services.length ? 'Nothing renews in the next 60 days' : 'No services yet'} text={services.length ? 'Renewal dates for your domains and email will show up here.' : 'Register a domain or set up Premium Email and it will appear here with its renewal date.'}>
              {!services.length && <Link href="/panel/domains" className="btn btn--light btn--sm">Find a domain</Link>}
            </EmptyState>
          ) : (
            <div className={s.rows}>
              {renewals.map((x) => (
                <div key={x.id} className={s.row}>
                  <span className="icon-tile icon-tile--accent"><Icon name={PRODUCT_ICON[x.product] ?? 'layers'} stroke="var(--accent)" /></span>
                  <span className={s.rowMain}>
                    <span className={s.rowTitle}>{x.label}</span>
                    <span className={s.rowSub}>{PRODUCT_LABEL[x.product] ?? x.product} · {x.cancelAtPeriodEnd ? 'Ends' : 'Renews'} {formatDate(x.currentPeriodEnd)}</span>
                  </span>
                  <StatusPill status={x.status} />
                </div>
              ))}
            </div>
          )}
        </Section>

        <Section title="Billing" more={canPay ? { href: '/panel/billing', label: 'Billing & Payments' } : undefined} delay={240}>
          <div className={s.cardBody} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span className={s.statLabel}>Balance due</span>
            <span className={s.statValue}>{canPay ? formatMoney(balance) : '—'}</span>
            <span className={s.statSub}>{!canPay ? 'Visible to owners and billing members' : balance ? 'See Billing & Payments to pay' : 'You’re all paid up'}</span>
          </div>
        </Section>
      </div>
    </>
  );
}
