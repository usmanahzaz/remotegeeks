'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, useTransition } from 'react';
import { Icon } from '@/components/Icon';
import { searchDomains, type SearchResult } from '@/lib/domains/actions';
import { formatUsd } from '@/lib/pricing/rules';
import { lineTotal, useCart } from './cart';
import s from './domains.module.css';

type Suggestion = { extension: string; price: number; regular: number; transfer: number | null };

/** onCheckout: shown inside another screen (the builder's Launchpad tab), whose own checkout opens instead of the page. */
export function DomainSearch({ initialMode, initialQuery, suggestions, canBuy, onCheckout }: { initialMode: 'register' | 'transfer'; initialQuery?: string; suggestions: Suggestion[]; canBuy: boolean; onCheckout?: () => void }) {
  const [mode, setMode] = useState(initialMode);
  const [query, setQuery] = useState(initialQuery ?? '');
  const [results, setResults] = useState<SearchResult[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [searched, setSearched] = useState('');
  const [pending, start] = useTransition();
  const input = useRef<HTMLInputElement>(null);
  const cart = useCart();
  const inCart = new Set(cart.lines.map((l) => l.domain));

  useEffect(() => { setMode(initialMode); }, [initialMode]);
  // Arriving from the website's search box: search straight away
  const ran = useRef(false);
  useEffect(() => {
    if (initialQuery && !ran.current) { ran.current = true; run(initialQuery, initialMode); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialQuery]);

  const run = (q = query, m = mode) => {
    if (!q.trim()) { input.current?.focus(); return; }
    setSearched(q);
    start(async () => {
      const r = await searchDomains(q, m);
      setError(r.error ?? null);
      setResults(r.results ?? null);
    });
  };

  const switchMode = (m: 'register' | 'transfer') => {
    setMode(m);
    setResults(null);
    setError(null);
    input.current?.focus();
  };

  const toggle = (r: SearchResult) => {
    if (inCart.has(r.domain)) cart.remove(r.domain);
    else cart.add({ domain: r.domain, kind: mode, years: mode === 'transfer' ? 1 : Math.max(1, r.minYears), price: r.price, renew: r.renew, minYears: r.minYears, maxYears: r.maxYears });
  };

  const total = cart.lines.reduce((sum, l) => sum + lineTotal(l), 0);
  const exact = results?.[0];

  return (
    <>
      <section className={`card enter ${s.hero}`} style={{ ['--delay' as string]: '60ms' }}>
        <div className={s.tabs} role="tablist" aria-label="What would you like to do?">
          <button role="tab" aria-selected={mode === 'register'} onClick={() => switchMode('register')}>Register</button>
          <button role="tab" aria-selected={mode === 'transfer'} onClick={() => switchMode('transfer')}>Transfer</button>
        </div>
        <form className={s.bar} role="search" onSubmit={(e) => { e.preventDefault(); run(); }}>
          <Icon name="search" size={18} />
          <input
            ref={input}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={mode === 'transfer' ? 'yourdomain.com' : 'Find your name, e.g. yourbrand'}
            autoComplete="off" autoCapitalize="none" spellCheck={false} aria-label="Domain name"
          />
          <button type="submit" className="btn btn--dark btn--sm" disabled={pending} aria-busy={pending}>
            {pending ? <span className={s.spinner} aria-hidden="true" /> : null}{mode === 'transfer' ? 'Check' : 'Search'}
          </button>
        </form>
        {!results && !error && suggestions.length > 0 && (
          <div className={s.chips}>
            {suggestions.map((p) => (
              <button key={p.extension} type="button" className={s.chip} onClick={() => { const q = (query.split('.')[0] || '').trim(); if (q) { const next = `${q}${p.extension}`; setQuery(next); run(next); } else input.current?.focus(); }}>
                <strong>{p.extension}</strong>
                {mode === 'transfer' ? formatUsd(p.transfer ?? p.regular) : p.price < p.regular ? <><s>{formatUsd(p.regular)}</s>{formatUsd(p.price)}</> : formatUsd(p.price)}
              </button>
            ))}
          </div>
        )}
      </section>

      {(pending || results || error) && (
        <section className={`card ${s.results}`} aria-live="polite" aria-busy={pending}>
          {pending && !results ? (
            [0, 1, 2, 3].map((i) => <div key={i} className={s.resultSkel}><span /><span /><span /></div>)
          ) : error ? (
            <div className={s.resultError}><Icon name="shield" size={16} />{error}</div>
          ) : results ? (
            <div style={{ opacity: pending ? 0.5 : 1, transition: 'opacity 160ms' }}>
              {exact && (
                <p className={s.headline}>
                  {mode === 'transfer'
                    ? exact.status === 'taken' ? <>Good news — <strong>{exact.domain}</strong> can be transferred to us.</> : exact.status === 'available' ? <><strong>{exact.domain}</strong> isn’t registered yet. You can register it instead.</> : <>We couldn’t check <strong>{exact.domain}</strong> right now.</>
                    : exact.status === 'available' ? <><strong>{exact.domain}</strong> is available!</> : <><strong>{searched.includes('.') ? exact.domain : searched}</strong> — here’s what’s free:</>}
                </p>
              )}
              {results.map((r) => {
                const buyable = mode === 'transfer' ? r.status === 'taken' : r.status === 'available';
                const added = inCart.has(r.domain);
                return (
                  <div key={r.domain} className={`${s.result} ${buyable ? '' : s.resultOff}`}>
                    <span className={s.resultName}>{r.domain}</span>
                    <span className={s.resultStatus}>
                      {mode === 'transfer' ? (r.status === 'taken' ? 'Ready to transfer' : r.status === 'available' ? 'Not registered' : 'Couldn’t check') : r.status === 'available' ? 'Available' : r.status === 'taken' ? 'Taken' : 'Couldn’t check'}
                    </span>
                    {buyable && (
                      <span className={s.resultPrice}>
                        {mode === 'register' && r.price < r.regular && <s>{formatUsd(r.regular)}</s>}
                        {formatUsd(r.price)}<small>{mode === 'transfer' ? ' incl. 1 year' : ' first year'}</small>
                        {mode === 'register' && <small className={s.renewNote}>Renews at {formatUsd(r.renew)}/yr</small>}
                      </span>
                    )}
                    {buyable && canBuy && (
                      <button type="button" className={`btn btn--sm ${added ? 'btn--light' : 'btn--dark'} ${s.addBtn}`} onClick={() => toggle(r)} aria-pressed={added}>
                        {added ? <><Icon name="check" size={14} strokeWidth={2.4} />In cart</> : <><Icon name="plus" size={14} strokeWidth={2.4} />Add</>}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          ) : null}
        </section>
      )}

      {cart.ready && cart.lines.length > 0 && (
        <div className={s.cartBar} role="region" aria-label="Cart">
          <span className={s.cartCount}><Icon name="globe" size={16} />{cart.lines.length} domain{cart.lines.length > 1 ? 's' : ''}</span>
          <span className={s.cartNames}>{cart.lines.map((l) => l.domain).join(', ')}</span>
          <strong className={s.cartTotal}>{formatUsd(total)}</strong>
          {onCheckout
            ? <button type="button" className="btn btn--accent btn--sm" onClick={onCheckout}>Checkout<Icon name="arrow" size={14} className="arrow" /></button>
            : <Link href="/panel/domains/checkout" className="btn btn--accent btn--sm">Checkout<Icon name="arrow" size={14} className="arrow" /></Link>}
        </div>
      )}
    </>
  );
}
