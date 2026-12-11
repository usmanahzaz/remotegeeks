import Link from 'next/link';
import { Icon } from '@/components/Icon';
import { Reveal } from '@/components/Reveal';
import { BuildIcon, type BuildIconName } from './BuildIcon';
import { shotImg, phoneImg } from './showcase-img';
import { geekiePage as g } from '@/content/build';
import p from './geekie.module.css';

/**
 * The /geekie product page sections. The home page leads with the prompt box; this page explains the product:
 * a picture of the builder, a tour of what's inside, what it's made with, how it compares, then plans.
 */

/** The builder as a picture: chat on the left, the site on the right (drawn in HTML so it stays sharp) */
function BuilderMock() {
  return (
    <div className={p.window} aria-hidden="true">
      <div className={p.winBar}><span /><span /><span /><b>Geekie · NorTravel</b></div>
      <div className={p.winBody}>
        <div className={p.chat}>
          <div className={p.tabs}><span className={p.tabOn}><Icon name="sparkle" size={12} />Geekie</span><span><Icon name="rocket" size={12} />Launchpad</span><span><Icon name="layers" size={12} />Add-ons</span></div>
          <p className={p.me}>A website for my travel company with trips and a booking form</p>
          <p className={p.ai}><b>Done.</b> A home page, a page for each trip, and a booking form that saves every request to your database.</p>
          <p className={p.me}>Make the photo full width and add our logo</p>
          <p className={`${p.ai} ${p.aiWork}`}><span className={p.dot} /><span className={p.dot} /><span className={p.dot} />Updating the home page…</p>
          <div className={p.composer}><span>Ask Geekie to change anything…</span><i><Icon name="arrow" size={12} strokeWidth={2.4} /></i></div>
        </div>
        <div className={p.preview}>
          <div className={p.previewBar}><span className={p.live}><i />Live · v3</span><span className={p.addr}>nortravel.remotegeeks.online</span></div>
          <img {...shotImg('nortravel', '(max-width: 900px) 70vw, 460px')} alt="" />
        </div>
      </div>
    </div>
  );
}

export function GeekieHero() {
  return (
    <section id="build" className={p.hero}>
      <div className={`wrap ${p.heroGrid}`}>
        <div className={p.heroText}>
          <span className={`enter ${p.chip}`}><Icon name="sparkle" size={14} />{g.hero.chip}</span>
          <h1 className={`display enter ${p.heroTitle}`} style={{ ['--delay' as string]: '40ms' }}>
            {g.hero.title} <span className="serif-accent">{g.hero.titleAccent}</span>
          </h1>
          <p className={`lead enter`} style={{ ['--delay' as string]: '80ms' }}>{g.hero.lead}</p>
          <div className={`enter ${p.ctas}`} style={{ ['--delay' as string]: '120ms' }}>
            <Link href="/build" className="btn btn--dark btn--lg">{g.hero.primary}<Icon name="arrow" size={16} strokeWidth={2} className="arrow" /></Link>
            <Link href="#pricing" className="btn btn--light btn--lg">{g.hero.secondary}</Link>
          </div>
          <ul className={`enter ${p.ticks}`} style={{ ['--delay' as string]: '160ms' }}>
            {g.hero.ticks.map((t) => <li key={t}><Icon name="check" size={15} strokeWidth={2.4} />{t}</li>)}
          </ul>
        </div>
        <div className={`enter ${p.heroArt}`} style={{ ['--delay' as string]: '200ms' }}>
          <BuilderMock />
          <div className={p.phone} aria-hidden="true"><img {...phoneImg('taskflow', '130px')} alt="" /></div>
        </div>
      </div>
    </section>
  );
}

export function GeekieFacts() {
  return (
    <section className={p.facts} aria-label="Geekie at a glance">
      <Reveal stagger className={`wrap ${p.factsGrid}`}>
        {g.facts.map((f) => (
          <div key={f.big} className={p.fact}><strong>{f.big}</strong><span>{f.small}</span></div>
        ))}
      </Reveal>
    </section>
  );
}

/* ---------- Tour pictures ---------- */

function LaunchMock() {
  return (
    <div className={p.panel} aria-hidden="true">
      <div className={p.siteCard}>
        <span className={p.globe}><Icon name="globe" size={18} /></span>
        <div><small>Your site is live</small><b>nortravel.com</b></div>
        <span className={p.ok}>Connected</span>
      </div>
      <p className={p.panelHead}>Email for your domain</p>
      {[['mail', 'Premium Email', 'hello@nortravel.com', 'tintBlue'], ['layout', 'Google Workspace', 'Gmail, Drive and Meet', 'tintGreen']].map(([icon, t, sub, tint]) => (
        <div key={t} className={p.listRow}>
          <span className={`${p.tile} ${p[tint]}`}><BuildIcon name={icon as BuildIconName} size={16} /></span>
          <div><b>{t}</b><small>{sub}</small></div>
          <Icon name="chevron" size={14} className={p.chev} />
        </div>
      ))}
      <div className={p.cart}><span>1</span>nortravel.com<b>Checkout</b></div>
    </div>
  );
}

function AddonsMock() {
  const rows: [BuildIconName, string][] = [['calendar', 'Bookings and forms'], ['search', 'SEO and Google listing'], ['trend', 'Visitor analytics'], ['cart', 'Online store']];
  return (
    <div className={p.panel} aria-hidden="true">
      <p className={p.panelHead}>Included with Geekie</p>
      {rows.map(([icon, t]) => (
        <div key={t} className={p.listRow}>
          <span className={`${p.tile} ${p.tintAccent}`}><BuildIcon name={icon} size={16} /></span>
          <div><b>{t}</b><small className={p.incl}><Icon name="check" size={11} strokeWidth={2.6} />Included</small></div>
          <span className={p.addBtn}><Icon name="sparkle" size={12} />Add</span>
        </div>
      ))}
    </div>
  );
}

function CodeMock() {
  return (
    <div className={p.code} aria-hidden="true">
      <div className={p.codeTop}><span>nortravel</span><b><BuildIcon name="download" size={13} />Download</b><b><Icon name="branch" size={13} />Push to GitHub</b></div>
      <div className={p.codeBody}>
        <ul className={p.tree}>
          <li className={p.dir}>src</li><li>App.jsx</li><li className={p.on}>Trips.jsx</li><li>Booking.jsx</li>
          <li className={p.dir}>server</li><li>routes.js</li><li>auth.js</li><li>package.json</li>
        </ul>
        <pre>{`export function Trips({ trips }) {
  return (
    <section className="trips">
      {trips.map((trip) => (
        <TripCard key={trip.id} trip={trip} />
      ))}
    </section>
  );
}`}</pre>
      </div>
    </div>
  );
}

function ChatMock() {
  return (
    <div className={p.panel} aria-hidden="true">
      <div className={p.versions}>
        {['v3 · Logo and team', 'v2 · Booking form', 'v1 · First build'].map((v, i) => (
          <span key={v} className={i === 0 ? p.vOn : ''}>{v}</span>
        ))}
      </div>
      <p className={p.me}>Add our logo and these team photos</p>
      <div className={p.thumbs}>
        {[['image', 'logo.png'], ['image', 'team.jpg'], ['video', 'intro.mp4']].map(([i, n]) => <span key={n}><BuildIcon name={i as BuildIconName} size={14} />{n}</span>)}
      </div>
      <p className={p.ai}><b>Done.</b> Your logo is in the header and the team photos are on the About page. Both look right on phones too.</p>
      <div className={p.devices}><span className={p.devOn}><BuildIcon name="monitor" size={14} /></span><span><BuildIcon name="tablet" size={14} /></span><span><BuildIcon name="phone" size={14} /></span></div>
    </div>
  );
}

const TOUR_ART = { chat: ChatMock, launch: LaunchMock, addons: AddonsMock, code: CodeMock } as const;

export function GeekieTour() {
  return (
    <section className="section" aria-labelledby="tour-title">
      <div className="wrap stack" style={{ gap: 72 }}>
        <Reveal className="section-head section-head--center">
          <span className="eyebrow">{g.tour.eyebrow}</span>
          <h2 id="tour-title" className="h2">{g.tour.title}</h2>
          <p className="lead">{g.tour.lead}</p>
        </Reveal>
        {g.tour.items.map((t, i) => {
          const Art = TOUR_ART[t.art];
          return (
            <Reveal key={t.title} className={`${p.tourRow} ${i % 2 ? p.flip : ''}`}>
              <div className={p.tourText}>
                <span className={p.tourIcon}><BuildIcon name={t.icon} size={20} /></span>
                <h3 className="h3">{t.title}</h3>
                <p className="muted">{t.text}</p>
                <ul className={p.points}>{t.points.map((x) => <li key={x}><Icon name="check" size={15} strokeWidth={2.4} />{x}</li>)}</ul>
              </div>
              <div className={p.tourArt}><Art /></div>
            </Reveal>
          );
        })}
      </div>
    </section>
  );
}

export function GeekieMade() {
  return (
    <section className="section section--tint" aria-labelledby="made-title">
      <div className="wrap stack" style={{ gap: 44 }}>
        <Reveal className="section-head">
          <span className="eyebrow">{g.made.eyebrow}</span>
          <h2 id="made-title" className="h2">{g.made.title}</h2>
          <p className="lead">{g.made.lead}</p>
        </Reveal>
        <Reveal stagger className={p.gallery}>
          {g.made.items.map((m) => (
            <figure key={m.img} className={p.shot}>
              <div className={p.shotImg}><img {...shotImg(m.img, '(max-width: 700px) 90vw, 380px')} alt={`${m.name}: ${m.kind}`} loading="lazy" decoding="async" /></div>
              <figcaption><b>{m.name}</b><span>{m.kind}</span></figcaption>
            </figure>
          ))}
        </Reveal>
      </div>
    </section>
  );
}

export function GeekieCompare() {
  const { compare } = g;
  const mark = (v: boolean | string) =>
    v === true ? <Icon name="check" size={18} strokeWidth={2.4} className={p.yes} /> : v === false ? <span className={p.no}>–</span> : <span>{v}</span>;
  return (
    <section className="section" aria-labelledby="compare-title">
      <div className="wrap stack" style={{ gap: 40 }}>
        <Reveal className="section-head section-head--center">
          <span className="eyebrow">{compare.eyebrow}</span>
          <h2 id="compare-title" className="h2">{compare.title}</h2>
        </Reveal>
        <Reveal className={p.tableWrap}>
          <table className={p.table}>
            <thead><tr><th scope="col"><span className="sr-only">Feature</span></th>{compare.cols.map((c, i) => <th key={c} scope="col" className={i === 0 ? p.us : ''}>{c}</th>)}</tr></thead>
            <tbody>
              {compare.rows.map((r) => (
                <tr key={r.label}><th scope="row">{r.label}</th>{r.values.map((v, i) => <td key={i} className={i === 0 ? p.us : ''}>{mark(v)}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </Reveal>
        <p className={p.small}>{compare.note}</p>
      </div>
    </section>
  );
}
