import s from './build.module.css';

/**
 * A moving strip of real sites made with RemoteGeeks Build (screenshots of live test builds, see
 * public/images/build-showcase). Decorative: screen readers get one sentence instead.
 */
const sites = [
  { img: 'wick-and-wax-dashboard', host: 'wick-and-wax.remotegeeks.online', alt: 'A sales dashboard for a candle shop' },
  { img: 'fade-and-co-barbers', host: 'fade-and-co.remotegeeks.online', alt: 'A booking site for a barber shop' },
  { img: 'bean-club-app', host: '', alt: 'A coffee loyalty stamp card app on a phone', phone: true },
  { img: 'crumb-bakery', host: 'crumb-bakery.remotegeeks.online', alt: 'A bakery website' },
  { img: 'fretboard-progress', host: 'fretboard-progress.remotegeeks.online', alt: 'A guitar teacher’s student tracker' },
];

function Shots({ eager }: { eager?: boolean }) {
  return (
    <>
      {sites.map((x) =>
        x.phone ? (
          <div key={x.img} className={s.shotPhone}>
            <img src={`/images/build-showcase/${x.img}.webp`} alt="" width={400} height={564} loading={eager ? 'eager' : 'lazy'} decoding="async" />
          </div>
        ) : (
          <figure key={x.img} className={s.shot}>
            <div className={s.shotBar}><i /><i /><i /><span>{x.host}</span></div>
            <img src={`/images/build-showcase/${x.img}.webp`} alt="" width={880} height={550} loading={eager ? 'eager' : 'lazy'} decoding="async" />
          </figure>
        ),
      )}
    </>
  );
}

export function Showcase() {
  return (
    <div className={s.showcase}>
      <p className="sr-only">Real things built with RemoteGeeks Build: {sites.map((x) => x.alt.toLowerCase()).join(', ')}.</p>
      <div className={s.track} aria-hidden="true">
        <Shots eager />
        <Shots />
      </div>
    </div>
  );
}
