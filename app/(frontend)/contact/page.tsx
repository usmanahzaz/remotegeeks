import Link from 'next/link';
import { getContent } from '@/lib/cms/get-content';
import { Icon } from '@/components/Icon';
import { Reveal } from '@/components/Reveal';
import { ContactForm } from '@/components/contact/ContactForm';
import s from '@/components/contact/contact.module.css';

export const metadata = { title: 'Contact' };

export default async function ContactPage() {
  const contact = await getContent('contact');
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
            <ContactForm content={contact} />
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
            <div className={s.office}>
              <span className="icon-tile icon-tile--accent"><Icon name={office.icon} stroke="var(--accent)" /></span>
              <span className={s.officeText}>
                <span className={s.officeTitle}>{office.title}</span>
                <span className={s.channelBody}>{office.text}</span>
              </span>
            </div>
          </Reveal>
        </div>
      </section>
    </>
  );
}
