'use client';

import { useState, useTransition } from 'react';
import { payOrder, renewDomainNow } from '@/lib/orders/actions';
import { formatUsd } from '@/lib/pricing/rules';
import s from './panel.module.css';

const go = (url: string) => (url.startsWith('http') ? window.location.assign(url) : (window.location.href = url));

/** "Pay now" for an unpaid order. */
export function PayNow({ reference, label = 'Pay now', variant = 'accent' }: { reference: string; label?: string; variant?: 'accent' | 'light' | 'dark' }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <span style={{ display: 'inline-flex', flexDirection: 'column', gap: 6, alignItems: 'flex-end' }}>
      <button type="button" className={`btn btn--${variant} btn--sm`} disabled={pending} onClick={() => start(async () => { const r = await payOrder(reference); if (r.url) go(r.url); else setError(r.error ?? null); })}>
        {pending ? <><span className={s.spinner} aria-hidden="true" />Opening…</> : label}
      </button>
      {error && <span className={s.fieldError}>{error}</span>}
    </span>
  );
}

/** Renew a domain now for 1–N years. */
export function RenewNow({ domain, renewPrice, maxYears }: { domain: string; renewPrice: number; maxYears: number }) {
  const [years, setYears] = useState(1);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div style={{ padding: 20, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
      <span style={{ fontSize: 14, color: 'var(--muted)', maxWidth: 420 }}>Add years now, whether or not auto-renew is on. Time is added to the current expiry date.</span>
      <span style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <select value={years} onChange={(e) => setYears(Number(e.target.value))} aria-label="Years to renew" style={{ height: 36, borderRadius: 9, border: '1px solid var(--line-2)', padding: '0 10px', font: 'inherit', fontSize: 14 }}>
          {Array.from({ length: maxYears }, (_, i) => i + 1).map((y) => <option key={y} value={y}>{y} year{y > 1 ? 's' : ''} · {formatUsd(renewPrice * y)}</option>)}
        </select>
        <button type="button" className="btn btn--dark btn--sm" disabled={pending} onClick={() => start(async () => { const r = await renewDomainNow(domain, years); if (r.url) go(r.url); else setError(r.error ?? null); })}>
          {pending ? <><span className={s.spinner} aria-hidden="true" />Opening…</> : 'Renew now'}
        </button>
      </span>
      {error && <span className={s.fieldError} style={{ width: '100%' }}>{error}</span>}
    </div>
  );
}

export function PrintButton() {
  return <button type="button" className="btn btn--dark btn--sm" onClick={() => window.print()}>Print or save as PDF</button>;
}
