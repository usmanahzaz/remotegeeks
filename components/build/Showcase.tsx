import s from './build.module.css';

/**
 * A moving strip of example sites and apps (public/images/build-showcase): websites in a browser frame, apps on a
 * phone. Decorative: screen readers get one sentence instead.
 */
type Item = { kind: 'shot'; img: string; host: string; alt: string } | { kind: 'phone'; img: string; alt: string };

const items: Item[] = [
  { kind: 'shot', img: 'artverse', host: 'artverse.remotegeeks.online', alt: 'A digital art marketplace' },
  { kind: 'phone', img: 'pulseplay', alt: 'A music streaming app' },
  { kind: 'shot', img: 'chronotask', host: 'chronotask.remotegeeks.online', alt: 'A task and project management site' },
  { kind: 'shot', img: 'learnly', host: 'learnly.remotegeeks.online', alt: 'A learning dashboard for students' },
  { kind: 'shot', img: 'nortravel', host: 'nortravel.remotegeeks.online', alt: 'A travel site for Norway and Iceland' },
  { kind: 'shot', img: 'mediview', host: 'mediview.remotegeeks.online', alt: 'A patient portal for a clinic' },
  { kind: 'phone', img: 'taskflow', alt: 'A daily planner app' },
  { kind: 'shot', img: 'pixelnest', host: 'pixelnest.remotegeeks.online', alt: 'A creative studio website' },
];

function Items({ eager }: { eager?: boolean }) {
  const loading = eager ? 'eager' : 'lazy';
  return (
    <>
      {items.map((x) => {
        const src = `/images/build-showcase/${x.img}.webp`;
        return x.kind === 'phone' ? (
          <div key={x.img} className={s.shotPhone}>
            <img src={src} alt="" width={800} height={1422} loading={loading} decoding="async" />
          </div>
        ) : (
          <figure key={x.img} className={s.shot}>
            <div className={s.shotBar}><i /><i /><i /><span>{x.host}</span></div>
            <img src={src} alt="" width={1600} height={900} loading={loading} decoding="async" />
          </figure>
        );
      })}
    </>
  );
}

export function Showcase() {
  return (
    <div className={s.showcase}>
      <p className="sr-only">Examples of what you can build with Geekie: {items.map((x) => x.alt.toLowerCase()).join(', ')}.</p>
      <div className={s.track} aria-hidden="true">
        <Items eager />
        <Items />
      </div>
    </div>
  );
}
