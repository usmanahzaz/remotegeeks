import { Icon, type IconName } from '@/components/Icon';
import { Reveal } from '@/components/Reveal';
import { ButtonLink } from '@/components/ui';
import x from './showcase.module.css';

/* Lively marketing sections for the Premium Email page. Photos live in /public/images/email/. */

const PEOPLE = [
  { img: '/images/email/person-1.jpg', domain: 'brightleaf', tld: '.studio', mail: 'hello' },
  { img: '/images/email/person-2.jpg', domain: 'northpeak', tld: '.co', mail: 'sales' },
  { img: '/images/email/person-3.jpg', domain: 'urbanroast', tld: '.cafe', mail: 'orders' },
  { img: '/images/email/person-4.jpg', domain: 'lumenlegal', tld: '.com', mail: 'advice' },
  { img: '/images/email/person-5.jpg', domain: 'fitwithsara', tld: '.com', mail: 'sara' },
  { img: '/images/email/person-6.jpg', domain: 'cobaltbuild', tld: '.io', mail: 'projects' },
];

/** "Your name, your domain" — a slowly drifting strip of people with their business addresses. */
export function PeopleMarquee() {
  const cards = [...PEOPLE, ...PEOPLE];
  return (
    <section className={`section ${x.peopleSection}`}>
      <div className={`wrap ${x.peopleGrid}`}>
        <Reveal className={x.peopleHead}>
          <span className="eyebrow">Look the part</span>
          <h2 className={x.bigTitle}>Every great business <span className="serif-accent">has its own address.</span></h2>
          <p className="lead">Swap the free-mail address for one that matches your website. Customers notice — and they reply.</p>
          <ButtonLink href="#plans" arrow>See plans</ButtonLink>
        </Reveal>
        <div className={x.marquee} aria-hidden="true">
          <div className={x.track}>
            {cards.map((p, i) => (
              <figure key={i} className={x.person}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.img} alt="" loading="lazy" />
                <figcaption>
                  <span><Icon name="globe" size={14} /><span><b>{p.domain}</b>{p.tld}</span></span>
                  <span><Icon name="mail" size={14} /><span><b>{p.mail}</b>@{p.domain}{p.tld}</span></span>
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

/** Photo + four animated product mock-ups. */
export function WinClients() {
  return (
    <section className="section">
      <div className="wrap">
        <div className={x.split}>
          <Reveal className={x.splitText}>
            <span className="eyebrow">Win more clients</span>
            <h2 className={x.bigTitle}>Send with confidence. <span className="serif-accent">See who’s interested.</span></h2>
            <p className="lead">Know the moment your proposal is opened, reply in one click with saved templates, and never forget a follow-up again.</p>
          </Reveal>
          <Reveal className={x.photo}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/images/email/team.jpg" alt="Two colleagues reviewing an email on a laptop" loading="lazy" />
            <div className={x.photoBadge}><span className={x.pulse} />Proposal opened · just now</div>
          </Reveal>
        </div>

        <Reveal stagger className={x.mocks}>
          <div className={x.mock}>
            <h3>Read receipts</h3>
            <div className={x.mockBody}>
              <div className={`${x.note} ${x.n1}`}><span className={x.face}>IR</span><span><b>Isla</b> opened your email<small>Just now</small></span><i className={x.dotGreen} /></div>
              <div className={`${x.note} ${x.n2}`}><span className={`${x.face} ${x.faceAlt}`}>AK</span><span><b>Adam</b> clicked your link<small>4 min ago</small></span><i className={x.dotAmber} /></div>
            </div>
          </div>
          <div className={x.mock}>
            <h3>Email templates</h3>
            <div className={x.mockBody}>
              <div className={x.sheet}>
                <div className={x.sheetHead}><Icon name="file" size={14} />Template library</div>
                <span className={x.tpl}>Introduction</span>
                <span className={x.tpl}>Price quote</span>
                <span className={`${x.tpl} ${x.tplOn}`}>Follow-up <em>Insert ↵</em></span>
              </div>
            </div>
          </div>
          <div className={x.mock}>
            <h3>Follow-up reminders</h3>
            <div className={x.mockBody}>
              <div className={x.sheet}>
                <div className={x.sheetHead}><Icon name="bolt" size={14} />If no reply, remind me…</div>
                <span className={`${x.chip} ${x.c1}`}>Tomorrow · 9:00</span>
                <span className={`${x.chip} ${x.c2}`}>Monday · 9:00</span>
                <span className={`${x.chip} ${x.c3}`}>Pick a date</span>
              </div>
            </div>
          </div>
          <div className={x.mock}>
            <h3>Schedule send</h3>
            <div className={x.mockBody}>
              <div className={x.sheet}>
                <div className={x.sheetHead}><Icon name="mail" size={14} />Q3 proposal — Kitefield</div>
                <div className={x.sendRow}><span>Sending at 8:00 AM</span><b>Their time</b></div>
                <div className={x.bar}><span /></div>
                <div className={x.sent}><Icon name="check" size={13} strokeWidth={2.6} />Delivered</div>
              </div>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

const STEPS = [
  { title: 'Pick a plan', text: 'Choose mailboxes and pay monthly or yearly.' },
  { title: 'Connect your domain', text: 'Use one you own or register a new one.' },
  { title: 'We set up DNS', text: 'MX, SPF and DKIM done for you on RemoteGeeks DNS.' },
  { title: 'Start sending', text: 'Web, desktop, iPhone and Android — in minutes.' },
];

/** Dark band: from checkout to first email in four steps. */
export function DarkSteps() {
  return (
    <section className={x.dark}>
      <div aria-hidden="true" className={x.stars} />
      <div aria-hidden="true" className={x.globe} />
      <div className={`wrap ${x.darkInner}`}>
        <Reveal className={x.darkHead}>
          <h2>From checkout to inbox. <span>In about ten minutes.</span></h2>
          <p>No IT person needed. We handle the technical parts so you can get back to work.</p>
        </Reveal>
        <Reveal stagger className={x.darkSteps}>
          {STEPS.map((s, i) => (
            <div key={s.title} className={x.darkStep}>
              <em>0{i + 1}</em>
              <b>{s.title}</b>
              <span>{s.text}</span>
            </div>
          ))}
        </Reveal>
      </div>
    </section>
  );
}

const ESSENTIALS: { icon: IconName; title: string; text: string }[] = [
  { icon: 'layout', title: 'Calendar & contacts', text: 'Built in, and shared with your team.' },
  { icon: 'globe', title: 'Web, iOS & Android', text: 'Your inbox, synced everywhere.' },
  { icon: 'shield', title: 'Anti-spam & anti-virus', text: 'Protection on every message.' },
  { icon: 'lock', title: 'Two-factor sign-in', text: 'Your business mail, kept secure.' },
  { icon: 'check', title: 'SPF, DKIM & DMARC', text: 'Set up for you so your mail lands.' },
  { icon: 'database', title: 'Up to 50 GB per mailbox', text: 'Room to keep every conversation.' },
  { icon: 'migrate', title: 'Free import', text: 'Bring old emails and contacts across.' },
  { icon: 'headset', title: 'Real human support', text: 'People who answer, not bots.' },
];

export function Essentials() {
  return (
    <section className="section section--tint">
      <div className="wrap">
        <Reveal className="section-head section-head--center">
          <span className="eyebrow">The essentials</span>
          <h2 className={x.bigTitle}>Everything you’d expect. <span className="serif-accent">And then some.</span></h2>
        </Reveal>
        <Reveal stagger className={x.ess}>
          {ESSENTIALS.map((e) => (
            <div key={e.title} className={x.essCard}>
              <Icon name={e.icon} size={20} />
              <b>{e.title}</b>
              <span>{e.text}</span>
            </div>
          ))}
        </Reveal>
      </div>
    </section>
  );
}

/** Full-bleed photo closing banner. */
export function PhotoCta({ fromPrice }: { fromPrice?: string }) {
  return (
    <section className={x.photoCta}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="pan" src="/images/email/office-night.jpg" alt="" loading="lazy" />
      <div className={x.photoCtaShade} />
      <Reveal className={`wrap ${x.photoCtaInner}`}>
        <h2>Your business deserves <span>a better address.</span></h2>
        <p>Professional email{fromPrice ? ` from ${fromPrice} per mailbox` : ''}. Set up today, cancel anytime.</p>
        <div className={x.photoCtaBtns}>
          <ButtonLink href="#plans" variant="white" size="lg" arrow>Choose a plan</ButtonLink>
          <ButtonLink href="/domains" variant="ghost-dark" size="lg">Need a domain?</ButtonLink>
        </div>
      </Reveal>
    </section>
  );
}
