import { getContent } from '@/lib/cms/get-content';
import { Icon } from '@/components/Icon';
import { Reveal } from '@/components/Reveal';
import { SectionHead, CtaBanner } from '@/components/ui';
import s from '@/components/about/about.module.css';
import { pageMeta } from '@/lib/seo';

export const metadata = pageMeta({ title: 'About RemoteGeeks: One Platform for Apps, Domains and Email', absoluteTitle: true, description: 'Why we built RemoteGeeks: hosting a website and shipping an app shouldn’t need two companies and two dashboards, so we made one platform for apps, domains and email.', path: '/about' });

export default async function AboutPage() {
  const about = await getContent('about');
  const { hero, mission, principles, story, cta } = about;

  return (
    <>
      {/* ---------- Hero ---------- */}
      <section className={s.hero}>
        <div className={`wrap ${s.heroText}`}>
          <span className="eyebrow enter">{hero.eyebrow}</span>
          <h1 className={`display enter ${s.heroTitle}`} style={{ ['--delay' as string]: '80ms' }}>
            {hero.title} <span className="serif-accent">{hero.titleAccent}</span>
          </h1>
          <p className={`enter ${s.heroLead}`} style={{ ['--delay' as string]: '160ms' }}>{hero.lead}</p>
        </div>
      </section>

      {/* ---------- Photo ---------- */}
      <section className={s.photoSection}>
        <div className="wrap">
          <div className="enter" style={{ ['--delay' as string]: '240ms' }}>
            <div className={`float zoom ${s.photo}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={hero.image.src} alt={hero.image.alt} />
            </div>
          </div>
        </div>
      </section>

      {/* ---------- Mission ---------- */}
      <section className={s.missionSection}>
        <div className={`wrap ${s.split}`}>
          <div className={s.splitHead}><SectionHead eyebrow={mission.eyebrow} title={mission.title} /></div>
          <Reveal className={`${s.splitBody} ${s.prose}`} delay={80}>
            {mission.paragraphs.map((p) => <p key={p}>{p}</p>)}
          </Reveal>
        </div>
      </section>

      {/* ---------- Principles ---------- */}
      <section className={`section--tint ${s.principlesSection}`}>
        <div className={`wrap ${s.split}`}>
          <div className={s.splitHead}><SectionHead eyebrow={principles.eyebrow} title={principles.title} /></div>
          <Reveal stagger className={`${s.splitBody} ${s.principles}`}>
            {principles.items.map((p) => (
              <div key={p.title} className={s.principle}>
                <span className="icon-tile"><Icon name={p.icon} stroke="var(--ink)" /></span>
                <span className={s.principleText}>
                  <span className={s.principleTitle}>{p.title}</span>
                  <span className={s.principleBody}>{p.text}</span>
                </span>
              </div>
            ))}
          </Reveal>
        </div>
      </section>

      {/* ---------- Story ---------- */}
      <section className="section">
        <div className={`wrap ${s.split}`}>
          <div className={s.splitHead}><SectionHead eyebrow={story.eyebrow} title={story.title} /></div>
          <Reveal as="ol" stagger className={`${s.splitBody} ${s.timeline}`}>
            {story.milestones.map((m) => (
              <li key={m.title} className={s.milestone}>
                <span aria-hidden="true" className={`${s.node} ${m.current ? s.nodeCurrent : ''}`} />
                <span className={s.milestoneText}>
                  {/* A year still in placeholder form ("[YEAR]") isn't shown */}<span className={s.year}>{/^\[.*\]$/.test(m.year) ? '' : m.year}</span>
                  <span className={s.milestoneTitle}>{m.title}</span>
                  <span className={s.milestoneBody}>{m.text}</span>
                </span>
              </li>
            ))}
          </Reveal>
        </div>
      </section>

      <CtaBanner {...cta} />
    </>
  );
}
