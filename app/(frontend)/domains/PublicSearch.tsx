'use client';

import { useEffect, useRef, useState } from 'react';
import { Icon } from '@/components/Icon';
import { formatUsd } from '@/lib/pricing/rules';
import type { SearchResult } from '@/lib/domains/search';
import d from './domains.module.css';

/**
 * The Domains page's search: anyone sees availability and prices straight away; buying continues in the portal
 * (sign-up first if needed, with the search kept). Without JavaScript the form still goes to the portal's search.
 */
export function PublicSearch({ initialQuery }: { initialQuery?: string }) {
  const [query, setQuery] = useState(initialQuery ?? '');
  const [results, setResults] = useState<SearchResult[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [searched, setSearched] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const seq = useRef(0);

  const run = async (q: string) => {
    const name = q.trim();
    if (!name) { input.current?.focus(); return; }
    const id = ++seq.current;
    setBusy(true); setError(null);
    try {
      const r = await fetch(`/api/domains/search?q=${encodeURIComponent(name)}`, { cache: 'no-store' });
      const body = (await r.json().catch(() => ({}))) as { results?: SearchResult[]; error?: string };
      if (id !== seq.current) return;
      setSearched(name);
      setResults(body.results ?? null);
      setError(body.results ? null : body.error ?? 'Search isn’t working right now. Please try again in a moment.');
      try { window.history.replaceState(null, '', `/domains?q=${encodeURIComponent(name)}`); } catch { /* not important */ }
    } catch {
      if (id === seq.current) setError('Search isn’t working right now. Check your connection and try again.');
    } finally {
      if (id === seq.current) setBusy(false);
    }
  };

  // Arriving with ?q= (a shared link, or the search box elsewhere on the site): search straight away
  const ran = useRef(false);
  useEffect(() => {
    if (initialQuery && !ran.current) { ran.current = true; void run(initialQuery); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialQuery]);

  const buy = (domain: string) => `/panel/domains?q=${encodeURIComponent(domain)}`;
  const exact = results?.[0];

  return (
    <>
      <form action="/panel/domains" method="get" className={`enter ${d.search}`} style={{ ['--delay' as string]: '200ms' }} role="search" onSubmit={(e) => { e.preventDefault(); void run(query); }}>
        <Icon name="search" size={18} />
        <input ref={input} name="q" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search for your name, e.g. yourbrand" aria-label="Domain name" autoComplete="off" autoCapitalize="none" spellCheck={false} required />
        <button type="submit" className="btn btn--dark btn--sm" disabled={busy} aria-busy={busy}>{busy ? 'Searching…' : 'Search'}</button>
      </form>

      <div className={d.results} aria-live="polite">
        {error && <p className={d.resultError} role="alert">{error}</p>}
        {results && results.length > 0 && (
          <div className={`card ${d.resultCard}`}>
            {exact && (
              <div className={d.resultHead}>
                {exact.status === 'available'
                  ? <><Icon name="check" size={16} /><span><strong>{exact.domain}</strong> is available</span></>
                  : exact.status === 'taken'
                    ? <span><strong>{exact.domain}</strong> is taken. Here are other options for “{searched.split('.')[0]}”.</span>
                    : <span>Results for <strong>{searched}</strong></span>}
              </div>
            )}
            <ul className={d.resultList}>
              {results.map((r) => (
                <li key={r.domain} className={r.status === 'available' ? undefined : d.resultMuted}>
                  <span className={d.resultName}>{r.domain}</span>
                  {r.status === 'available' ? (
                    <>
                      <span className={d.resultPrice}>
                        {r.price < r.regular && <s>{formatUsd(r.regular)}</s>} <strong>{formatUsd(r.price)}</strong><small>/first year</small>
                        <small className={d.resultRenew}>renews at {formatUsd(r.renew)}/yr</small>
                      </span>
                      <a href={buy(r.domain)} className="btn btn--accent btn--sm">Buy</a>
                    </>
                  ) : r.status === 'taken' ? (
                    <span className={d.resultTaken}>Taken</span>
                  ) : (
                    <a href={buy(r.domain)} className="link-inline">Check availability</a>
                  )}
                </li>
              ))}
            </ul>
            <p className={d.resultNote}>Free WHOIS privacy where the extension allows it. Prices in US dollars.</p>
          </div>
        )}
      </div>
    </>
  );
}
