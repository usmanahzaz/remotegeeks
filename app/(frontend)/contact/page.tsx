import Link from 'next/link';
import { getContent } from '@/lib/cms/get-content';
import { getCatalog } from '@/lib/billing/catalog';
import { Icon } from '@/components/Icon';
import { Reveal } from '@/components/Reveal';
import { ContactForm } from '@/components/contact/ContactForm';
import s from '@/components/contact/contact.module.css';
import { pageMeta } from '@/lib/seo';

export const metadata = pageMeta({ title: 'Contact RemoteGeeks: Sales and Support', absoluteTitle: true, description: 'Talk to the RemoteGeeks team about Geekie, hosting, domains, business email or your account. Send us a message or open a ticket from your portal.', path: '/contact' });

export default async function ContactPage({ searchParams }: { searchParams: Promise<{ topic?: string; plan?: string }> }) {
  const contact = await getContent('contact');
  // Arriving from a plan's "Contact us" button: the topic is picked and the message names the plan (from our own
  // catalogue, never text from the link)
  const sp = await searchParams;
  const topic = contact.form.topics.some((t) => t.value === sp.topic) ? sp.topic : undefined;
  const plan = sp.plan ? (await getCatalog()).find((p) => p.slug === sp.plan) : undefined;
  const product = plan ? (plan.product === 'cloud' ? 'Cloud Hosting' : plan.product === 'web' ? 'Hosting' : 'Launchpad') : null;
  const message = plan ? `I’d like to order ${product} (${plan.name}). Please get in touch to set it up.` : undefined;
  const { hero, image, channels, office } = contact;

  return (
    <>
      {/* ---------- Hero ---------- */}
      <section className={s.hero}>
        <div aria-hidden="true" className={s.heroBg}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="pan" src="/images/hero-bg.jpg" alt="" />
        </div>
        <div className={`wrap ${s.heroText}`}>
          <span className="eyebrow enter">{hero.eyebrow}</span>
          <h1 className={`display enter ${s.heroTitle}`} style={{ ['--delay' as string]: '80ms' }}>{hero.title}</h1>
          <p className={`enter ${s.heroLead}`} style={{ ['--delay' as string]: '160ms' }}>{hero.lead}</p>
        </div>
      </section>

      {/* ---------- Form + channels ---------- */}
      <section className={s.body}>
        <div className={`wrap ${s.layout}`}>
          <div className={`enter ${s.formCard}`} style={{ ['--delay' as string]: '220ms' }}>
            <ContactForm content={contact} initialTopic={topic ?? (plan ? (plan.product === 'cloud' ? 'cloud' : plan.product === 'launchpad' ? 'launchpad' : 'sales') : undefined)} initialMessage={message} />
          </div>

          <Reveal as="aside" stagger className={s.aside}>
            <div className={`zoom ${s.photo}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={image.src} alt={image.alt} />
            </div>
            <div className={s.channels}>
              {channels.map((c) => (
                <Link key={c.title} href={c.href} className={s.channel}>
                  <span className="icon-tile icon-tile--accent"><Icon name={c.icon} stroke="var(--accent)" /></span>
                  <span className={s.channelText}>
                    <span className={s.channelTitle}>{c.title}</span>
                    <span className={s.channelBody}>{c.text}</span>
                  </span>
                </Link>
              ))}
            </div>
            {/* Hidden while the address is still a placeholder from the design */}
            {!/^\[.*\]$/.test(office.text.trim()) && (
            <div className={s.office}>
              <span className="icon-tile icon-tile--accent"><Icon name={office.icon} stroke="var(--accent)" /></span>
              <span className={s.officeText}>
                <span className={s.officeTitle}>{office.title}</span>
                <span className={s.channelBody}>{office.text}</span>
              </span>
            </div>
            )}
          </Reveal>
        </div>
      </section>
    </>
  );
}
