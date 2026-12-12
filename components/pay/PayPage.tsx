'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { parsePay, PaymentPanel } from './pay';
import s from './pay.module.css';

/** The payment form as a full page on our site (where a pay link lands when it isn't opened as a pop-up). */
export function PayPage({ back }: { back: string }) {
  const [pay, setPay] = useState<ReturnType<typeof parsePay> | undefined>(undefined);
  useEffect(() => { setPay(parsePay(window.location.href)); }, []);
  return (
    <div className={s.page}>
      <div className={s.pageHead}>
        <h1 className="h3">Secure payment</h1>
        <Link href={back} className="link-inline">Back</Link>
      </div>
      {pay === null
        ? <p className="muted">This payment link has expired. Go back and press the pay button again.</p>
        : <PaymentPanel pay={pay ?? null} />}
    </div>
  );
}
