'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from '@/components/Icon';
import s from './portal.module.css';

type Line = { at: string; text: string; level?: string };
type Filter = 'all' | 'errors';

/** Runtime logs: refreshed every few seconds while live, with search, an errors filter and download. */
export function RuntimeLogs({ appRef, appName }: { appRef: string; appName: string }) {
  const [lines, setLines] = useState<Line[] | null>(null);
  const [running, setRunning] = useState(true);
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [paused, setPaused] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const stick = useRef(true);

  useEffect(() => {
    let stop = false;
    const load = async () => {
      if (paused || document.visibilityState !== 'visible') return;
      try {
        const r = await fetch(`/api/launchpad/apps/${encodeURIComponent(appRef)}/logs?lines=300`, { cache: 'no-store' });
        if (!r.ok) throw new Error(String(r.status));
        const d = (await r.json()) as { lines: Line[]; running: boolean };
        if (!stop) { setLines(d.lines); setRunning(d.running); setError(null); }
      } catch {
        if (!stop) setError('Couldn’t load logs. Retrying…');
      }
    };
    load();
    const t = setInterval(load, 4000);
    return () => { stop = true; clearInterval(t); };
  }, [appRef, paused]);

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (lines ?? []).filter((l) => (filter === 'errors' ? l.level === 'error' || l.level === 'warn' : true) && (!needle || l.text.toLowerCase().includes(needle)));
  }, [lines, q, filter]);

  useEffect(() => { if (stick.current && box.current) box.current.scrollTop = box.current.scrollHeight; }, [shown]);

  const download = () => {
    const text = (lines ?? []).map((l) => `${l.at} ${l.level ?? 'info'} ${l.text}`).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
    a.download = `${appName}-logs-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.txt`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <>
      <div className={s.logTools}>
        <input className="input" placeholder="Search logs" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search logs" />
        <span className={s.seg} role="group" aria-label="Filter">
          <button type="button" aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>All</button>
          <button type="button" aria-pressed={filter === 'errors'} onClick={() => setFilter('errors')}>Errors</button>
        </span>
        <button type="button" className="btn btn--light btn--sm" onClick={() => setPaused((v) => !v)}>{paused ? 'Resume' : 'Pause'}</button>
        <button type="button" className="btn btn--light btn--sm" onClick={download} disabled={!lines?.length}><Icon name="file" size={14} /> Download</button>
        {error && <span className="muted" style={{ fontSize: 13 }}>{error}</span>}
      </div>
      <div style={{ padding: '0 20px 20px' }}>
        <div ref={box} className={s.logs} tabIndex={0} role="log" aria-label="Runtime logs" onScroll={(e) => { const el = e.currentTarget; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40; }}>
          {lines === null && <span className={s.logWait}>Loading logs…</span>}
          {lines !== null && !running && <span className={s.logWait}>The app isn’t running, so there are no live logs. Deploy or start it to see output here.</span>}
          {lines !== null && running && shown.length === 0 && <span className={s.logWait}>{q || filter !== 'all' ? 'No lines match.' : 'No output yet.'}</span>}
          {shown.map((l, i) => (
            <div key={`${l.at}-${i}`} className={`${s.logLine} ${l.level === 'error' ? s.l_error : l.level === 'warn' ? s.l_warn : ''}`}>
              <time dateTime={l.at}>{new Date(l.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</time>
              <span>{l.text}</span>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
