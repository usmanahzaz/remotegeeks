import s from './build.module.css';
import { phoneImg, shotImg } from './showcase-img';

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

/** `first`: the copy on screen when the page opens. Its first few screens load straight away; everything else when it scrolls near. */
function Items({ first }: { first?: boolean }) {
  return (
    <>
      {items.map((x, i) => {
        const now = first && i < 4;
        const load = { loading: now ? ('eager' as const) : ('lazy' as const), fetchPriority: now && i < 2 ? ('high' as const) : undefined, decoding: 'async' as const };
        return x.kind === 'phone' ? (
          <div key={x.img} className={s.shotPhone}>
            <img {...phoneImg(x.img, '(max-width: 640px) 112px, 168px')} alt="" {...load} />
          </div>
        ) : (
          <figure key={x.img} className={s.shot}>
            <div className={s.shotBar}><i /><i /><i /><span>{x.host}</span></div>
            <img {...shotImg(x.img, '(max-width: 640px) 320px, 480px')} alt="" {...load} />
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
        <Items first />
        <Items />
      </div>
    </div>
  );
}
