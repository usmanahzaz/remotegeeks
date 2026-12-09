import type { ReactNode } from 'react';
import s from './build.module.css';

/**
 * A moving strip of real sites made with RemoteGeeks Build (screenshots of live test builds, see
 * public/images/build-showcase), with each one's logo on a tile in its own colours. Decorative: screen readers
 * get one sentence instead.
 */
const marks = {
  flame: <path d="M12 2.5c1.2 3.6 5.5 5.6 5.5 10.6a5.5 5.5 0 0 1-11 0c0-2.7 1.6-4.4 2.7-5.4.3 1.8 1.3 2.8 2.7 3.2-.6-3.2.2-6 .1-8.4z" />,
  scissors: (<><circle cx="6" cy="6" r="3" /><circle cx="6" cy="18" r="3" /><path d="M8.6 7.6 20 18M8.6 16.4 20 6" /></>),
  cup: (<><path d="M4 9.5h13v4.5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z" /><path d="M17 11h1.5a2.5 2.5 0 0 1 0 5H17M8.5 3c-.6 1.1.6 2.2 0 3.5M12.5 3c-.6 1.1.6 2.2 0 3.5" /></>),
  wheat: <path d="M12 21.5V8M12 8C10 7 9 5 9 3c2 1 3 3 3 5Zm0 0c2-1 3-3 3-5-2 1-3 3-3 5Zm0 5c-2.5-.5-4-2.3-4.5-4.5 2.5.5 4 2.3 4.5 4.5Zm0 0c2.5-.5 4-2.3 4.5-4.5-2.5.5-4 2.3-4.5 4.5Zm0 5c-2.5-.5-4-2.3-4.5-4.5 2.5.5 4 2.3 4.5 4.5Zm0 0c2.5-.5 4-2.3 4.5-4.5-2.5.5-4 2.3-4.5 4.5Z" />,
  guitar: (<><path d="m13.5 10.5 6-6M17.5 2.5l4 4" /><path d="M11 9.6a3.8 3.8 0 0 0-5.4.4 3.3 3.3 0 0 0-.5 3.9 2.9 2.9 0 0 0-2.1 2.6 3.4 3.4 0 0 0 3.6 3.6 2.9 2.9 0 0 0 2.6-2.1 3.3 3.3 0 0 0 3.9-.5 3.8 3.8 0 0 0 .4-5.4z" /><circle cx="9.2" cy="14.8" r="1.4" /></>),
} satisfies Record<string, ReactNode>;

type Item =
  | { kind: 'shot'; img: string; host: string; alt: string }
  | { kind: 'phone'; img: string; alt: string }
  | { kind: 'logo'; name: string; mark: keyof typeof marks; bg: string; fg: string; small?: boolean };

const items: Item[] = [
  { kind: 'shot', img: 'wick-and-wax-dashboard', host: 'wick-and-wax.remotegeeks.online', alt: 'A sales dashboard for a candle shop' },
  { kind: 'logo', name: 'Bean Club', mark: 'cup', bg: '#5b3a1e', fg: '#f6e7d2' },
  { kind: 'shot', img: 'fade-and-co-barbers', host: 'fade-and-co.remotegeeks.online', alt: 'A booking site for a barber shop' },
  { kind: 'logo', name: 'Crumb Bakery', mark: 'wheat', bg: 'linear-gradient(150deg, #ffe08a, #f2a65a 70%, #d9773a)', fg: '#4a230c', small: true },
  { kind: 'phone', img: 'bean-club-app', alt: 'A coffee loyalty stamp card app on a phone' },
  { kind: 'logo', name: 'Wick & Wax', mark: 'flame', bg: '#c8793c', fg: '#fff7ee' },
  { kind: 'shot', img: 'crumb-bakery', host: 'crumb-bakery.remotegeeks.online', alt: 'A bakery website' },
  { kind: 'logo', name: 'Fade & Co.', mark: 'scissors', bg: '#111110', fg: '#d4a94e', small: true },
  { kind: 'shot', img: 'fretboard-progress', host: 'fretboard-progress.remotegeeks.online', alt: 'A guitar teacher’s student tracker' },
  { kind: 'logo', name: 'Fretboard', mark: 'guitar', bg: '#fbefe4', fg: '#e07a3f' },
];

function Items({ eager }: { eager?: boolean }) {
  return (
    <>
      {items.map((x) => {
        if (x.kind === 'logo') {
          return (
            <div key={x.name} className={`${s.logoTile} ${x.small ? s.logoSm : ''}`} style={{ background: x.bg, color: x.fg }}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                {marks[x.mark]}
              </svg>
              <span>{x.name}</span>
            </div>
          );
        }
        const src = `/images/build-showcase/${x.img}.webp`;
        const loading = eager ? 'eager' : 'lazy';
        return x.kind === 'phone' ? (
          <div key={x.img} className={s.shotPhone}>
            <img src={src} alt="" width={400} height={564} loading={loading} decoding="async" />
          </div>
        ) : (
          <figure key={x.img} className={s.shot}>
            <div className={s.shotBar}><i /><i /><i /><span>{x.host}</span></div>
            <img src={src} alt="" width={880} height={550} loading={loading} decoding="async" />
          </figure>
        );
      })}
    </>
  );
}

export function Showcase() {
  const described = items.flatMap((x) => (x.kind === 'logo' ? [] : [x.alt.toLowerCase()]));
  return (
    <div className={s.showcase}>
      <p className="sr-only">Real things built with RemoteGeeks Build: {described.join(', ')}.</p>
      <div className={s.track} aria-hidden="true">
        <Items eager />
        <Items />
      </div>
    </div>
  );
}
