import Link from 'next/link';
import { Icon, type IconName } from '@/components/Icon';
import { StatusPill } from '@/components/panel/StatusPill';
import { EmptyState, PageHead, Section, SoonNote, formatDate } from '@/components/panel/ui';
import { getPayloadClient, requirePanel } from '@/lib/panel/session';
import { getEmailPlanPrices } from '@/lib/pricing/catalog';
import { formatUsd } from '@/lib/pricing/rules';
import { EmailCompare } from '@/components/email/Compare';
import type { Tier } from '@/lib/email/titan-plans';
import s from '@/components/panel/panel.module.css';

export const metadata = { title: 'Premium Email' };

const FEATURES: { icon: IconName; title: string; text: string }[] = [
  { icon: 'mail', title: 'You@yourbrand.com', text: 'Professional addresses on your own domain, for every person on your team.' },
  { icon: 'layout', title: 'Webmail and apps', text: 'A fast inbox in the browser, plus apps for iPhone and Android. Works with Outlook too.' },
  { icon: 'shield', title: 'Spam and virus protection', text: 'Incoming mail is filtered before it reaches you.' },
  { icon: 'sliders', title: 'Setup done for you', text: 'We check your DNS records and fix them in one click when your domain is with us.' },
];

export default async function EmailPage() {
  const { customer, organisation } = await requirePanel();
  const payload = await getPayloadClient();
  const plans = await getEmailPlanPrices();
  const { docs } = await payload.find({ collection: 'services', where: { organisation: { equals: organisation.id }, product: { equals: 'email' } }, sort: 'label', depth: 0, limit: 100, user: customer, overrideAccess: false });

  return (
    <>
      <PageHead title="Premium Email" lead="Business email on your own domain." action={plans.length ? <Link href="/panel/email/new" className="btn btn--dark btn--sm">Set up Premium Email</Link> : <SoonNote>Plans open shortly</SoonNote>} />

      <Section title="Your email" delay={60}>
        {docs.length === 0 ? (
          <EmptyState icon="mail" title="No email plans yet" text="Pick a domain, choose how many mailboxes you need, and you're ready in minutes. Add or remove mailboxes any time.">
            {plans.length > 0 ? <Link href="/panel/email/new" className="btn btn--dark btn--sm">Choose a plan</Link> : <Link href="/panel/domains" className="btn btn--light btn--sm">See your domains</Link>}
          </EmptyState>
        ) : (
          <div className={s.rows}>
            {docs.map((d) => (
              <Link key={d.id} href={`/panel/email/${d.domain ?? d.label}`} className={s.row}>
                <span className="icon-tile icon-tile--accent"><Icon name="mail" stroke="var(--accent)" /></span>
                <span className={s.rowMain}><span className={s.rowTitle}>{d.label}</span><span className={s.rowSub}>{d.quantity ?? 1} mailbox{(d.quantity ?? 1) > 1 ? 'es' : ''} · {d.cancelAtPeriodEnd ? 'Ends' : 'Renews'} {formatDate(d.currentPeriodEnd)}</span></span>
                <StatusPill status={d.status} />
                <Icon name="chevron" size={16} style={{ color: 'var(--faint)' }} />
              </Link>
            ))}
          </div>
        )}
      </Section>

      {plans.length > 0 && (
        <div className={`reveal-stagger is-visible ${s.plans}`}>
          {plans.map((p) => (
            <div key={p.slug} className={`card ${s.plan} ${p.featured ? s.planFeatured : ''}`}>
              <div className={s.planHead}>
                <strong>{p.name}</strong>
                {p.featured && <span className={s.planBadge}>Most popular</span>}
              </div>
              {p.blurb && <p className={s.planBlurb}>{p.blurb}</p>}
              <div className={s.planPrice}>{formatUsd(p.monthly)}<small>per mailbox / month</small></div>
              {p.yearly != null && <span className={s.planYearly}>or {formatUsd(p.yearly)} per mailbox / year</span>}
              <ul className={s.planFeatures}>
                {p.features.map((f) => <li key={f}><Icon name="check" size={14} strokeWidth={2.4} />{f}</li>)}
              </ul>
              <Link href={`/panel/email/new?plan=${p.slug}`} className={`btn ${p.featured ? 'btn--dark' : 'btn--light'} btn--sm btn--block`}>Choose {p.name}</Link>
            </div>
          ))}
        </div>
      )}

      {plans.some((p) => p.tier) && (
        <details className={`card ${s.panelCard} ${s.compareBox}`}>
          <summary className={s.cardHead}><span className={s.cardTitle}>Compare all features</span><Icon name="chevron" size={16} /></summary>
          <EmailCompare tiers={plans.map((p) => p.tier).filter(Boolean) as Tier[]} names={Object.fromEntries(plans.filter((p) => p.tier).map((p) => [p.tier, p.name]))} />
        </details>
      )}

      <div className={`reveal-stagger is-visible ${s.features}`}>
        {FEATURES.map((f) => (
          <div key={f.title} className={`card ${s.feature}`}>
            <span className="icon-tile icon-tile--accent icon-tile--md"><Icon name={f.icon} size={16} stroke="var(--accent)" /></span>
            <strong>{f.title}</strong>
            <p>{f.text}</p>
          </div>
        ))}
      </div>
    </>
  );
}
