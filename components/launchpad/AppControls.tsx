'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Icon } from '@/components/Icon';
import { cancelDeploy, redeployApp, removeApp, rollbackTo, runApp } from '@/lib/launchpad/actions';
import s from './portal.module.css';
import p from '@/components/panel/panel.module.css';

type R = { ok: true } | { ok: false; error: string };

function useAction() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = (fn: () => Promise<R>, after?: () => void) => start(async () => {
    setError(null);
    const r = await fn();
    if (!r.ok) setError(r.error);
    else { after?.(); router.refresh(); }
  });
  return { pending, error, run };
}

/** Header quick actions: Redeploy, Restart, Stop/Start. */
export function QuickActions({ appRef, status, hasLive, canManage }: { appRef: string; status: string; hasLive: boolean; canManage: boolean }) {
  const { pending, error, run } = useAction();
  if (!canManage) return null;
  const stopped = status === 'stopped';
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6 }}>
      <div className={s.quick}>
        <button type="button" className="btn btn--dark btn--sm" disabled={pending || status === 'suspended'} onClick={() => run(() => redeployApp(appRef))}><Icon name="rocket" size={14} /> Redeploy</button>
        {hasLive && !stopped && <button type="button" className="btn btn--light btn--sm" disabled={pending} onClick={() => run(() => runApp(appRef, 'restart'))}>Restart</button>}
        {hasLive && !stopped && <button type="button" className="btn btn--light btn--sm" disabled={pending} onClick={() => confirm('Stop this app? Visitors will see an error until you start it again.') && run(() => runApp(appRef, 'stop'))}>Stop</button>}
        {stopped && <button type="button" className="btn btn--light btn--sm" disabled={pending} onClick={() => run(() => runApp(appRef, 'start'))}>Start</button>}
      </div>
      {error && <span className={p.fieldError} role="alert">{error}</span>}
    </div>
  );
}

/** Rollback / Cancel buttons on a deployment row. */
export function DeploymentButtons({ appRef, id, status, isCurrent, canManage }: { appRef: string; id: number; status: string; isCurrent: boolean; canManage: boolean }) {
  const { pending, error, run } = useAction();
  if (!canManage) return <span />;
  const running = ['queued', 'building', 'deploying'].includes(status);
  return (
    <span style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4 }}>
      {running && <button type="button" className="btn btn--light btn--sm" disabled={pending} onClick={() => run(() => cancelDeploy(appRef, id))}>Cancel</button>}
      {!running && !isCurrent && ['live', 'superseded'].includes(status) && (
        <button type="button" className="btn btn--light btn--sm" disabled={pending} onClick={() => confirm('Roll back to this version? It replaces what’s live now.') && run(() => rollbackTo(appRef, id))}>Roll back</button>
      )}
      {error && <span className={p.fieldError} role="alert">{error}</span>}
    </span>
  );
}

type Line = { at: string; text: string; level?: string };

/** Streams a deployment's build log over SSE and refreshes the page when its status changes. */
export function LiveBuildLog({ deploymentId, initialStatus }: { deploymentId: number; initialStatus: string }) {
  const router = useRouter();
  const [lines, setLines] = useState<Line[]>([]);
  const [status, setStatus] = useState(initialStatus);
  const [lost, setLost] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const next = useRef(0);
  const statusRef = useRef(initialStatus);

  useEffect(() => {
    let es: EventSource | null = null;
    let stopped = false;
    let retry: ReturnType<typeof setTimeout>;
    const open = () => {
      es = new EventSource(`/api/launchpad/deployments/${deploymentId}/stream?since=${next.current}`);
      es.addEventListener('log', (e) => {
        const d = JSON.parse((e as MessageEvent).data) as { lines: Line[]; next: number };
        next.current = d.next;
        setLines((l) => [...l, ...d.lines]);
        setLost(false);
      });
      es.addEventListener('status', (e) => {
        const d = JSON.parse((e as MessageEvent).data) as { status: string };
        if (statusRef.current !== d.status) { statusRef.current = d.status; setStatus(d.status); router.refresh(); }
      });
      es.addEventListener('end', () => { stopped = true; es?.close(); router.refresh(); });
      es.onerror = () => {
        es?.close();
        if (stopped) return;
        setLost(true);
        retry = setTimeout(open, 2500); // the server closes long streams; pick up where we left off
      };
    };
    open();
    return () => { stopped = true; es?.close(); clearTimeout(retry); };
  }, [deploymentId, router]);

  useEffect(() => {
    if (stick.current && box.current) box.current.scrollTop = box.current.scrollHeight;
  }, [lines]);

  const running = ['queued', 'building', 'deploying'].includes(status);
  return (
    <div
      ref={box}
      className={s.logs}
      tabIndex={0}
      role="log"
      aria-live="polite"
      aria-label="Build log"
      onScroll={(e) => { const el = e.currentTarget; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40; }}
    >
      {lines.length === 0 && <span className={s.logWait}>{running ? 'Waiting for the build to start…' : 'No build output.'}</span>}
      {lines.map((l, i) => (
        <div key={i} className={`${s.logLine} ${l.level === 'error' ? s.l_error : l.level === 'warn' ? s.l_warn : ''}`}>
          <time dateTime={l.at}>{new Date(l.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</time>
          <span>{l.text}</span>
        </div>
      ))}
      {running && <div><span className={s.cursor} /></div>}
      {lost && running && <div className={s.logWait}>Reconnecting…</div>}
    </div>
  );
}

/** Delete with typed confirmation. */
export function DeleteApp({ appRef, name }: { appRef: string; name: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  if (!open) return <div><button type="button" className="btn btn--light btn--sm" style={{ color: '#a1281f' }} onClick={() => setOpen(true)}>Delete app…</button></div>;
  return (
    <div className={s.confirmBox}>
      <p style={{ fontSize: 14 }}>This stops <strong>{name}</strong>, removes its address and deletes its deployments and variables. It can’t be undone. Type <strong>{name}</strong> to confirm.</p>
      <input className="input" value={typed} onChange={(e) => setTyped(e.target.value)} aria-label={`Type ${name} to confirm`} autoFocus />
      {error && <span className={p.fieldError} role="alert">{error}</span>}
      <div style={{ display: 'flex', gap: 8 }}>
        <button type="button" className="btn btn--dark btn--sm" style={{ background: '#a1281f', borderColor: '#a1281f' }} disabled={pending || typed.trim() !== name} onClick={() => start(async () => {
          const r = await removeApp(appRef, typed);
          if (!r.ok) return setError(r.error);
          router.push('/panel/launchpad');
        })}>{pending ? 'Deleting…' : 'Delete permanently'}</button>
        <button type="button" className="btn btn--light btn--sm" onClick={() => { setOpen(false); setTyped(''); }}>Cancel</button>
      </div>
    </div>
  );
}
