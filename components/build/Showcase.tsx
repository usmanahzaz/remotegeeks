import s from './build.module.css';

/**
 * A moving strip of small example apps under the prompt box, drawn in HTML/CSS (no screenshots), so it stays sharp
 * and light. Decorative: screen readers get one sentence instead.
 */
const bars = [38, 52, 44, 70, 62, 84, 76];
const slots = [1, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1, 1];

function Tiles() {
  return (
    <>
      <div className={`${s.tile} ${s.tileDark}`}>
        <span className={s.tileKicker}>Weekly sales</span>
        <strong className={s.tileBig}>$12,480</strong>
        <div className={s.bars}>{bars.map((h, i) => <i key={i} style={{ height: `${h}%` }} />)}</div>
      </div>

      <div className={s.tile}>
        <span className={s.tileKicker}>Fade and Co. bookings</span>
        <div className={s.cal}>{slots.map((on, i) => <i key={i} className={on ? s.calOn : ''} />)}</div>
        <span className={s.tileBtn}>Book a chair</span>
      </div>

      <div className={`${s.tile} ${s.tileWarm}`}>
        <span className={s.tileSerif}>Crumb Bakery</span>
        <span className={s.tileText}>Fresh every morning from 7</span>
        <ul className={s.menu}>
          <li><span>Sourdough loaf</span><b>$7</b></li>
          <li><span>Almond croissant</span><b>$4</b></li>
          <li><span>Cinnamon bun</span><b>$3.5</b></li>
        </ul>
      </div>

      <div className={s.tile}>
        <span className={s.tileKicker}>Orders</span>
        <ul className={s.orders}>
          <li><span>#1042 Kitchen tiles</span><em className={s.pillGreen}>Delivered</em></li>
          <li><span>#1043 Oak shelves</span><em className={s.pillAmber}>On the way</em></li>
          <li><span>#1044 Wall paint</span><em className={s.pillGray}>Packing</em></li>
          <li><span>#1045 Door handles</span><em className={s.pillGray}>Packing</em></li>
        </ul>
      </div>

      <div className={`${s.tile} ${s.tilePhone}`}>
        <div className={s.phone}>
          <span className={s.tileKicker}>Bean Club</span>
          <strong className={s.phoneBig}>7 / 10</strong>
          <span className={s.tileText}>stamps to a free coffee</span>
          <div className={s.stamps}>{Array.from({ length: 10 }, (_, i) => <i key={i} className={i < 7 ? s.stampOn : ''} />)}</div>
        </div>
      </div>

      <div className={s.tile}>
        <span className={s.tileKicker}>Guitar lessons</span>
        <ul className={s.progress}>
          <li><span>Chords</span><i style={{ ['--p' as string]: '90%' }} /></li>
          <li><span>Strumming</span><i style={{ ['--p' as string]: '65%' }} /></li>
          <li><span>Scales</span><i style={{ ['--p' as string]: '40%' }} /></li>
          <li><span>First song</span><i style={{ ['--p' as string]: '15%' }} /></li>
        </ul>
      </div>
    </>
  );
}

export function Showcase() {
  return (
    <div className={s.showcase}>
      <p className="sr-only">Examples of things people build: a sales dashboard, a booking site, a bakery website, an order tracker, a loyalty card app and a lessons site.</p>
      <div className={s.track} aria-hidden="true">
        <Tiles />
        <Tiles />
      </div>
    </div>
  );
}
