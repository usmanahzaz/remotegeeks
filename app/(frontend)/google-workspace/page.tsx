import type { Metadata } from 'next';
import { Fragment } from 'react';
import { Icon, type IconName } from '@/components/Icon';
import { Reveal } from '@/components/Reveal';
import { ButtonLink, CtaBanner, FeatureGrid, SectionHead } from '@/components/ui';
import { BillingPlans } from '@/components/hosting/BillingPlans';
import { FaqSection } from '@/components/hosting/sections';
import { WorkspaceCalculator } from '@/components/workspace/Calculator';
import type { Plan } from '@/components/interactive';
import { getWorkspacePlanPrices } from '@/lib/pricing/catalog';
import { formatUsd } from '@/lib/pricing/rules';
import { GW_COMPARISON, GW_TIERS, GW_TIER_INFO, type GwTier } from '@/lib/workspace/plans';
import s from '@/components/hosting/hosting.module.css';
import x from '@/components/workspace/workspace.module.css';

export const metadata: Metadata = {
  title: 'Google Workspace',
  description: 'Business Gmail on your own domain with Drive, Meet, Calendar, Docs and Gemini — set up and supported by RemoteGeeks.',
};

const APPS: { name: string; icon: IconName; text: string; tone: string }[] = [
  { name: 'Gmail', icon: 'mail', text: 'Business email on your domain, with Google’s spam and phishing protection.', tone: 'a' },
  { name: 'Drive', icon: 'drive', text: 'Store, share and find every file — with shared drives for teams.', tone: 'b' },
  { name: 'Meet', icon: 'headset', text: 'Secure video meetings that open in a browser, no downloads needed.', tone: 'c' },
  { name: 'Calendar', icon: 'layout', text: 'Shared calendars, room booking and appointment pages.', tone: 'd' },
  { name: 'Docs', icon: 'file', text: 'Write together in real time, with comments and suggestions.', tone: 'a' },
  { name: 'Sheets', icon: 'database', text: 'Spreadsheets for budgets, trackers and reports — shared live.', tone: 'b' },
  { name: 'Slides', icon: 'layers', text: 'Presentations your whole team can build at once.', tone: 'c' },
  { name: 'Gemini', icon: 'sparkle', text: 'Google’s AI assistant to draft, summarise and organise.', tone: 'd' },
];

const FAQ = [
  { q: 'Can I use my existing domain?', a: 'Yes. Use any domain you own — registered with us or elsewhere. If your domain uses RemoteGeeks DNS we add Google’s records for you; otherwise we show you exactly what to add.' },
  { q: 'What’s the difference between users and mailboxes?', a: 'Each user is one person with their own Gmail address, storage and apps. You can also create free aliases (like sales@ or info@) and groups that deliver to several people.' },
  { q: 'Can I move my existing email to Google Workspace?', a: 'Yes. Google’s migration tools copy existing mail, contacts and calendars from most providers, and we can guide you through it. Your old email keeps working until you switch your domain’s MX records.' },
  { q: 'Can I add or remove users later?', a: 'You can add users at any time from your RemoteGeeks portal. On monthly plans you can also reduce users; Google’s annual plans allow adding users only until the renewal date.' },
  { q: 'Do I pay Google or RemoteGeeks?', a: 'You pay RemoteGeeks — one bill alongside your domains and other services. We handle the Google Workspace subscription and support for you.' },
  { q: 'What happens if I cancel?', a: 'Request cancellation from your portal before the renewal date. Make sure you’ve exported anything you need first; Google removes the subscription’s data after cancellation.' },
  { q: 'Is Gemini included?', a: 'Gemini AI features are included in Google Workspace business plans, with more capabilities on higher plans. Exact features depend on the plan and are set by Google.' },
];

export default async function GoogleWorkspacePage() {
  const plans = await getWorkspacePlanPrices();
  const hasYearly = plans.some((p) => p.yearly != null);
  const toPlan = (p: (typeof plans)[number], interval: 'month' | 'year'): Plan => {
    const yearly = interval === 'year' && p.yearly != null;
    return {
      name: p.name,
      blurb: p.blurb ?? '',
      price: formatUsd(yearly ? Math.round((p.yearly! / 12) * 100) / 100 : p.monthly),
      unit: yearly ? '/user/mo, billed yearly' : '/user/month',
      cta: 'Get started',
      href: `/panel/workspace/new?plan=${p.slug}${yearly ? '&interval=year' : ''}`,
      featured: p.featured || p.tier === 'gw_standard',
      features: p.features,
    };
  };
  const onSale = GW_TIERS.filter((t) => plans.some((p) => p.tier === t));
  const cols = onSale.length ? onSale : (['gw_starter', 'gw_standard', 'gw_plus'] as GwTier[]);
  const from = plans.length ? Math.min(...plans.map((p) => (p.yearly != null ? p.yearly / 12 : p.monthly))) : null;

  return (
    <>
      {/* ---------- Hero ---------- */}
      <section className={s.webHero}>
        <div aria-hidden="true" className={s.heroGlow}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="pan" src="/images/hero-bg.jpg" alt="" />
        </div>
        <div className={`wrap ${s.heroGrid}`}>
          <div className={s.heroText}>
            <span className="eyebrow enter">Google Workspace</span>
            <h1 className={`enter ${s.heroTitle}`} style={{ ['--delay' as string]: '80ms' }}>
              Gmail on your domain. <span className="serif-accent">Everything your team needs.</span>
            </h1>
            <p className={`enter ${s.heroLead}`} style={{ ['--delay' as string]: '160ms' }}>
              Professional email, video meetings, shared drives and Google’s AI — set up on your own domain by RemoteGeeks, billed with the rest of your services.
            </p>
            <ul className={`enter ${x.points}`} style={{ ['--delay' as string]: '200ms' }}>
              {['you@yourbusiness.com in Gmail', 'Drive, Meet, Docs, Sheets, Slides', 'Gemini AI built in', 'DNS set up for you'].map((pt) => <li key={pt}><Icon name="check" size={16} strokeWidth={2.4} stroke="var(--accent)" />{pt}</li>)}
            </ul>
            <div className={`enter ${s.heroCtas}`} style={{ ['--delay' as string]: '240ms' }}>
              <ButtonLink href="#plans" arrow>{from != null ? `See plans from ${formatUsd(from)}` : 'See plans'}</ButtonLink>
              <ButtonLink href="#calculator" variant="light">Price calculator</ButtonLink>
            </div>
          </div>
          <div className={`enter ${s.heroVisual}`} style={{ ['--delay' as string]: '300ms' }}>
            <div className={s.panelStage}>
              <div aria-hidden="true" className={s.stageBg}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img className="pan" src="/images/hero-bg.jpg" alt="" />
              </div>
              <div className={`window ${x.suite}`} aria-hidden="true">
                <div className={x.suiteHead}><span>Your workspace</span><span className={x.suiteDomain}>@yourbusiness.com</span></div>
                <div className={x.suiteGrid}>
                  {APPS.map((a, i) => (
                    <span key={a.name} className={`${x.app} ${x[`tone${a.tone.toUpperCase()}`]}`} style={{ animationDelay: `${450 + i * 70}ms` }}>
                      <Icon name={a.icon} size={18} /><small>{a.name}</small>
                    </span>
                  ))}
                </div>
                <div className={x.suiteToast}><span className={x.live} />Team meeting starting · 5 joined</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ---------- Apps ---------- */}
      <section className="section section--tint">
        <div className={`wrap ${s.stackGap}`}>
          <SectionHead eyebrow="One subscription" title={<>Every app your team uses, <span className="serif-accent">already connected.</span></>} lead="Email, files, meetings and documents that work together — on every device, from anywhere." />
          <Reveal stagger className={x.apps}>
            {APPS.map((a) => (
              <div key={a.name} className={`card ${x.appCard}`}>
                <span className={`${x.appIcon} ${x[`tone${a.tone.toUpperCase()}`]}`}><Icon name={a.icon} size={18} /></span>
                <b>{a.name}</b>
                <span>{a.text}</span>
              </div>
            ))}
          </Reveal>
        </div>
      </section>

      {/* ---------- Gemini ---------- */}
      <section className={x.gemini}>
        <div aria-hidden="true" className={x.geminiGlow} />
        <div className={`wrap ${x.geminiInner}`}>
          <Reveal className={x.geminiText}>
            <span className={x.geminiEyebrow}><Icon name="sparkle" size={14} /> Gemini AI</span>
            <h2>Write, summarise and plan <span>in seconds.</span></h2>
            <p>Gemini works inside the apps you already use: draft replies in Gmail, summarise long threads, turn notes into a plan in Docs and build formulas in Sheets. Features vary by plan.</p>
          </Reveal>
          <Reveal className={x.geminiCard}>
            <div className={x.prompt}><Icon name="sparkle" size={14} />Summarise this thread and draft a reply</div>
            <div className={x.answer}>
              <b>Summary</b>
              <span>The client approved the quote and wants delivery by Friday. They asked for an invoice to their finance team.</span>
              <b>Draft</b>
              <span>Thanks for confirming! We’ll deliver by Friday and send the invoice to your finance team today.</span>
            </div>
          </Reveal>
        </div>
      </section>

      {/* ---------- Plans ---------- */}
      <section id="plans" className="section">
        <div className={`wrap ${s.stackCenter}`}>
          <SectionHead center eyebrow="Plans" title="Pick the plan that fits." lead="Priced per user. Start small and add people as your team grows." />
          {plans.length ? (
            <BillingPlans
              plansByInterval={{ year: plans.map((p) => toPlan(p, 'year')), month: plans.map((p) => toPlan(p, 'month')) }}
              billing={hasYearly ? [{ value: 'month', label: 'Monthly', unit: '/user/month' }, { value: 'year', label: 'Yearly', unit: '/user/mo, billed yearly' }] : [{ value: 'month', label: 'Monthly', unit: '/user/month' }]}
              defaultValue={hasYearly ? 'year' : 'month'}
              label="Billing period"
            />
          ) : (
            <div className={`card ${x.soon}`}>Google Workspace plans open shortly. <a href="/contact" className="link-inline">Talk to us</a> to get started now.</div>
          )}
          <p className="muted" style={{ fontSize: 14 }}>Need Enterprise or more than 300 users? <a href="/contact" className="link-inline">Contact us</a>.</p>
        </div>
      </section>

      {/* ---------- Calculator ---------- */}
      {plans.length > 0 && (
        <section id="calculator" className="section section--tint">
          <div className={`wrap ${s.stackGap}`}>
            <SectionHead eyebrow="Price calculator" title={<>See your price <span className="serif-accent">before you buy.</span></>} lead="Choose a plan and how many people need an account." />
            <Reveal><WorkspaceCalculator plans={plans.map((p) => ({ slug: p.slug, name: p.name, monthly: p.monthly, yearly: p.yearly, minUsers: p.minMailboxes, featured: p.featured || p.tier === 'gw_standard' }))} /></Reveal>
          </div>
        </section>
      )}

      {/* ---------- Comparison ---------- */}
      <section id="compare" className="section">
        <div className={`wrap ${s.stackGap}`}>
          <SectionHead center eyebrow="Compare" title="Every plan, side by side." />
          <Reveal className={`card ${x.compare}`}>
            <table>
              <thead>
                <tr><th />{cols.map((t) => <th key={t}>{plans.find((p) => p.tier === t)?.name ?? GW_TIER_INFO[t].name}</th>)}</tr>
              </thead>
              <tbody>
                {GW_COMPARISON.map((g) => (
                  <Fragment key={g.group}>
                    <tr className={x.group}><td colSpan={cols.length + 1}>{g.group}</td></tr>
                    {g.rows.map((r) => (
                      <tr key={r.label}>
                        <td>{r.label}</td>
                        {cols.map((t) => {
                          const v = r.values[GW_TIERS.indexOf(t)];
                          return <td key={t}>{v === true ? <Icon name="check" size={16} strokeWidth={2.6} stroke="var(--green)" /> : v === false ? <span className={x.dash}>—</span> : v}</td>;
                        })}
                      </tr>
                    ))}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </Reveal>
          <p className="muted" style={{ fontSize: 13, textAlign: 'center' }}>Features are set by Google and may change. Storage is pooled across your organisation.</p>
        </div>
      </section>

      {/* ---------- Benefits ---------- */}
      <section className="section section--tint">
        <div className={`wrap ${s.stackGap}`}>
          <SectionHead eyebrow="Why businesses switch" title="Look established. Work from anywhere." />
          <FeatureGrid min={240} items={[
            { icon: 'mail', title: 'A trusted address', text: 'Email from your own domain builds confidence with every customer.' },
            { icon: 'shield', title: 'Google-grade security', text: 'Spam and phishing filtering, two-step verification and admin controls.' },
            { icon: 'globe', title: 'Work on any device', text: 'Gmail and Drive on the web, iPhone, Android, Mac and Windows.' },
            { icon: 'layers', title: 'Real-time collaboration', text: 'Edit documents together and stop emailing attachments back and forth.' },
            { icon: 'trend', title: 'Grows with you', text: 'Add a user in minutes when someone joins. Pay only for who you need.' },
            { icon: 'headset', title: 'Help when you need it', text: 'RemoteGeeks support for setup, DNS and billing questions.' },
          ]} />
        </div>
      </section>

      {/* ---------- Migration + DNS ---------- */}
      <section className="section">
        <div className={`wrap ${x.twoUp}`}>
          <Reveal className={`card ${x.panel}`}>
            <span className="icon-tile icon-tile--accent icon-tile--md"><Icon name="migrate" size={16} stroke="var(--accent)" /></span>
            <h3>Bring your email with you</h3>
            <p>Google’s migration tools copy mail, contacts and calendars from Outlook, Microsoft 365, cPanel and most other providers. We’ll point you to the right tool and help plan the switch so nothing gets lost.</p>
            <ol className={x.steps}><li>Create your users</li><li>Import existing mail</li><li>Switch your MX records</li></ol>
          </Reveal>
          <Reveal className={`card ${x.panel}`}>
            <span className="icon-tile icon-tile--accent icon-tile--md"><Icon name="globe" size={16} stroke="var(--accent)" /></span>
            <h3>DNS, handled</h3>
            <p>Google needs a few DNS records to verify your domain and deliver email. On RemoteGeeks DNS we add them for you automatically. On Cloudflare, GoDaddy or anywhere else, your portal shows each record with a copy button and checks it’s working.</p>
            <ol className={x.steps}><li>We detect where your DNS lives</li><li>Records added or shown to copy</li><li>We verify everything is live</li></ol>
          </Reveal>
        </div>
      </section>

      {/* ---------- Why RemoteGeeks ---------- */}
      <section className="section section--tint">
        <div className={`wrap ${s.split}`}>
          <div className={s.splitHead}><SectionHead eyebrow="Why RemoteGeeks" title={<>One place for your <span className="serif-accent">domain, email and billing.</span></>} lead="Buy Google Workspace alongside your domains and hosting, manage users and invoices in one portal, and talk to real people when you need help." /></div>
          <div className={s.splitBody}>
            <FeatureGrid min={220} items={[
              { icon: 'sliders', title: 'One portal', text: 'Domains, Google Workspace and billing together.' },
              { icon: 'bolt', title: 'Fast setup', text: 'Ordered, provisioned and DNS-ready in minutes.' },
              { icon: 'file', title: 'One invoice', text: 'Monthly or yearly, paid by card.' },
              { icon: 'headset', title: 'Human support', text: 'Tickets answered by our team.' },
            ]} />
          </div>
        </div>
      </section>

      <FaqSection eyebrow="FAQ" title="Questions, answered." note={{ before: 'Something else? ', link: { label: 'Contact us', href: '/contact' }, after: ' and we’ll help.' }} items={FAQ} />
      <CtaBanner title="Give your team Google Workspace today." text={from != null ? `Plans from ${formatUsd(from)} per user per month, set up on your domain by RemoteGeeks.` : 'Set up on your domain by RemoteGeeks.'} primary={{ label: 'Choose a plan', href: '#plans' }} secondary={{ label: 'Need a domain?', href: '/domains' }} />
    </>
  );
}
