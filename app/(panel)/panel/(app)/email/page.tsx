import Link from 'next/link';
import { Icon, type IconName } from '@/components/Icon';
import { StatusPill } from '@/components/panel/StatusPill';
import { EmptyState, PageHead, Section, SoonNote, formatDate } from '@/components/panel/ui';
import { getPayloadClient, requirePanel } from '@/lib/panel/session';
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
  const { docs } = await payload.find({ collection: 'services', where: { organisation: { equals: organisation.id }, product: { equals: 'email' } }, sort: 'label', depth: 0, limit: 100, user: customer, overrideAccess: false });

  return (
    <>
      <PageHead title="Premium Email" lead="Business email on your own domain." action={<SoonNote>Plans and checkout open shortly</SoonNote>} />

      <Section title="Your email" delay={60}>
        {docs.length === 0 ? (
          <EmptyState icon="mail" title="No email plans yet" text="Pick a domain, choose how many mailboxes you need, and you're ready in minutes. Add or remove mailboxes any time.">
            <Link href="/panel/domains" className="btn btn--light btn--sm">See your domains</Link>
          </EmptyState>
        ) : (
          <div className={s.rows}>
            {docs.map((d) => (
              <div key={d.id} className={s.row}>
                <span className="icon-tile icon-tile--accent"><Icon name="mail" stroke="var(--accent)" /></span>
                <span className={s.rowMain}><span className={s.rowTitle}>{d.label}</span><span className={s.rowSub}>Renews {formatDate(d.currentPeriodEnd)}</span></span>
                <StatusPill status={d.status} />
              </div>
            ))}
          </div>
        )}
      </Section>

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
