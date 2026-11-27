import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getContent } from '@/lib/cms/get-content';
import { comingSoonEnabled, isStaff, robots } from '@/lib/coming-soon';
import { Icon } from '@/components/Icon';
import { EarlyAccessForm } from '@/components/soon/EarlyAccessForm';
import s from '@/components/soon/soon.module.css';

export async function generateMetadata(): Promise<Metadata> {
  const [site, cs] = await Promise.all([getContent('site-settings'), getContent('coming-soon')]);
  return { title: `${site.name} — ${cs.eyebrow}`, description: cs.lead, icons: { icon: '/images/mark-dark.png' }, robots };
}

export default async function ComingSoonPage() {
  const [site, cs, enabled] = await Promise.all([getContent('site-settings'), getContent('coming-soon'), comingSoonEnabled()]);
  // Switched off: visitors go to the real site; staff may still preview this page
  if (!enabled && !(await isStaff())) redirect('/');

  return (
    <div className={s.page}>
      <div aria-hidden="true" className={s.glow}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="pan" src="/images/hero-bg.jpg" alt="" />
      </div>

      <header className={`wrap ${s.top}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className={s.logo} src={site.logo} alt={site.name} />
        {!enabled && <span className={s.preview}>Preview, coming soon mode is off</span>}
      </header>

      <main className={`wrap ${s.grid}`}>
        <section className={s.text}>
          <span className="eyebrow enter">{cs.eyebrow}</span>
          <h1 className={`enter ${s.title}`} style={{ ['--delay' as string]: '80ms' }}>
            {cs.title} <span className="serif-accent">{cs.titleAccent}</span>
          </h1>
          <p className={`enter ${s.lead}`} style={{ ['--delay' as string]: '160ms' }}>{cs.lead}</p>
          <ul className={`enter ${s.perks}`} style={{ ['--delay' as string]: '220ms' }}>
            {cs.perks.map((p) => (
              <li key={p}><span className="icon-tile icon-tile--accent icon-tile--sm"><Icon name="check" size={14} stroke="var(--accent)" strokeWidth={2.4} /></span>{p}</li>
            ))}
          </ul>
          <div className={`enter ${s.media}`} style={{ ['--delay' as string]: '280ms' }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={cs.image.src} alt={cs.image.alt} />
          </div>
        </section>

        <section className={`enter ${s.formCard}`} style={{ ['--delay' as string]: '200ms' }}>
          <EarlyAccessForm form={cs.form} />
        </section>
      </main>

      <footer className={`wrap ${s.foot}`}>
        <span>© {new Date().getFullYear()} {site.name}</span>
        <span>{cs.footerNote}</span>
      </footer>
    </div>
  );
}
