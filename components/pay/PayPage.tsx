'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { mountPayment } from './pay';
import s from './pay.module.css';

export function PayPage({ back }: { back: string }) {
  const el = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'missing'>('loading');

  useEffect(() => {
    const h = new URLSearchParams(window.location.hash.slice(1));
    const key = h.get('k');
    const secret = h.get('s');
    if (!key || !secret || !el.current) { setState('missing'); return; }
    let down: (() => void) | null = null;
    let gone = false;
    mountPayment(el.current, key, secret).then((d) => { if (gone) d(); else { down = d; setState('ready'); } }).catch(() => setState('missing'));
    return () => { gone = true; down?.(); };
  }, []);

  return (
    <div className={s.page}>
      <div className={s.pageHead}>
        <h1 className="h3">Secure payment</h1>
        <Link href={back} className="link-inline">Back</Link>
      </div>
      {state === 'missing' && <p className="muted">This payment link has expired. Go back and press the pay button again.</p>}
      <div className={s.pageCard} hidden={state === 'missing'}>
        {state === 'loading' && <div className={s.loading} role="status"><span className={s.spinner} aria-hidden="true" />Loading secure payment…</div>}
        <div ref={el} />
      </div>
      <p className={s.foot} style={{ border: 0 }}>Card details go straight to Stripe and are never stored by RemoteGeeks.</p>
    </div>
  );
}
