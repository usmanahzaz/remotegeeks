'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Icon } from '@/components/Icon';
import { addDatabase, removeDatabase, revealDatabase, setDatabaseLink } from '@/lib/launchpad/actions';
import s from './portal.module.css';
import p from '@/components/panel/panel.module.css';

export type DbView = { id: number; name: string; engine: 'postgresql' | 'mysql' | 'redis'; status: string; linked: boolean; envKey: string };
type Conn = { url: string; internalUrl: string; host: string; port: number; user?: string; password: string; database?: string };

const ENGINE: Record<DbView['engine'], string> = { postgresql: 'PostgreSQL', mysql: 'MySQL', redis: 'Redis' };

/** Project databases: create, connect to this app (auto-injects DATABASE_URL / REDIS_URL), show connection details, delete. */
export function DatabasesPanel({ appRef, dbs, canManage, canCreate, limitText }: { appRef: string; dbs: DbView[]; canManage: boolean; canCreate: boolean; limitText: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [engine, setEngine] = useState<DbView['engine']>('postgresql');
  const [name, setName] = useState('');
  const [connect, setConnect] = useState(true);
  const [conn, setConn] = useState<Record<number, Conn>>({});
  const [deleting, setDeleting] = useState<number | null>(null);
  const [typed, setTyped] = useState('');

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, after?: () => void) => start(async () => {
    setError(null);
    const r = await fn();
    if (!r.ok) return setError(r.error ?? 'Something went wrong.');
    after?.();
    router.refresh();
  });

  return (
    <div className={s.panelBody}>
      {error && <div className={`${p.notice} ${p.noticeError}`} role="alert"><Icon name="close" size={16} />{error}</div>}
      {dbs.length === 0 && !creating && <p className="muted" style={{ fontSize: 14 }}>No databases in this project yet. Create one and we’ll connect it to your app automatically.</p>}

      {dbs.map((d) => (
        <div key={d.id} className={s.domainBox}>
          <div className={s.domainRow}>
            <span className="icon-tile icon-tile--accent"><Icon name="database" stroke="var(--accent)" /></span>
            <span className={s.domainMain}><strong>{d.name}</strong><small>{ENGINE[d.engine]} · {d.linked ? `connected as ${d.envKey}` : 'not connected to this app'}</small></span>
            <span className={`${s.status} ${s[d.status === 'running' ? 's_live' : d.status === 'failed' ? 's_failed' : 's_building']}`}><span className={s.statusDot} />{d.status === 'running' ? 'Running' : d.status === 'failed' ? 'Failed' : 'Creating'}</span>
            {canManage && (
              <span style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button type="button" className="btn btn--light btn--sm" disabled={pending} onClick={() => run(() => setDatabaseLink(appRef, d.id, !d.linked))}>{d.linked ? 'Disconnect' : 'Connect to app'}</button>
                <button type="button" className="btn btn--light btn--sm" disabled={pending} onClick={() => conn[d.id] ? setConn(({ [d.id]: _, ...rest }) => rest) : start(async () => { const r = await revealDatabase(d.id); if (r.ok) setConn((m) => ({ ...m, [d.id]: r })); else setError(r.error); })}>{conn[d.id] ? 'Hide details' : 'Connection details'}</button>
              </span>
            )}
          </div>
          {conn[d.id] && (
            <div className={s.dnsSteps}>
              <dl className={s.connList}>
                <dt>Inside your project (use this in your app)</dt><dd><code className={s.breakAll}>{conn[d.id].internalUrl}</code></dd>
                <dt>From your computer</dt><dd><code className={s.breakAll}>{conn[d.id].url}</code></dd>
                <dt>Host / port</dt><dd><code>{conn[d.id].host}:{conn[d.id].port}</code></dd>
                {conn[d.id].user && <><dt>User</dt><dd><code>{conn[d.id].user}</code></dd></>}
                <dt>Password</dt><dd><code className={s.breakAll}>{conn[d.id].password}</code></dd>
              </dl>
              <p className="muted" style={{ fontSize: 13 }}>Keep these private. Anyone with them can read and change your data.</p>
            </div>
          )}
          {canManage && deleting === d.id && (
            <div className={s.confirmBox} style={{ margin: '0 16px 16px' }}>
              <p style={{ fontSize: 14 }}>This deletes <strong>{d.name}</strong> and all its data, and disconnects it from every app. It can’t be undone. Type <strong>{d.name}</strong> to confirm.</p>
              <input className="input" value={typed} onChange={(e) => setTyped(e.target.value)} aria-label={`Type ${d.name} to confirm`} autoFocus />
              <div style={{ display: 'flex', gap: 8 }}>
                <button type="button" className="btn btn--dark btn--sm" style={{ background: '#a1281f', borderColor: '#a1281f' }} disabled={pending || typed.trim() !== d.name} onClick={() => run(() => removeDatabase(d.id, typed), () => { setDeleting(null); setTyped(''); })}>Delete permanently</button>
                <button type="button" className="btn btn--light btn--sm" onClick={() => { setDeleting(null); setTyped(''); }}>Cancel</button>
              </div>
            </div>
          )}
          {canManage && deleting !== d.id && <div style={{ padding: '0 16px 12px', textAlign: 'right' }}><button type="button" className={s.textBtn} style={{ color: '#a1281f' }} onClick={() => setDeleting(d.id)}>Delete database…</button></div>}
        </div>
      ))}

      {canManage && (creating ? (
        <div className={s.domainBox} style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className={s.grid2}>
            <label className="field">Type
              <select className="input" value={engine} onChange={(e) => setEngine(e.target.value as DbView['engine'])}>
                <option value="postgresql">PostgreSQL</option><option value="mysql">MySQL</option><option value="redis">Redis</option>
              </select>
            </label>
            <label className="field">Name<input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder={engine === 'redis' ? 'cache' : 'main'} maxLength={40} /></label>
          </div>
          <label className={p.check}><input type="checkbox" checked={connect} onChange={(e) => setConnect(e.target.checked)} /> Connect it to this app ({engine === 'redis' ? 'REDIS_URL' : 'DATABASE_URL'})</label>
          <div className={s.actionsRow}>
            <button type="button" className="btn btn--light btn--sm" onClick={() => setCreating(false)}>Cancel</button>
            <button type="button" className="btn btn--dark btn--sm" disabled={pending} onClick={() => run(() => addDatabase(appRef, engine, name || (engine === 'redis' ? 'cache' : 'main'), connect), () => { setCreating(false); setName(''); })}>{pending ? 'Creating…' : 'Create database'}</button>
          </div>
        </div>
      ) : (
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn--dark btn--sm" disabled={!canCreate} onClick={() => setCreating(true)}><Icon name="plus" size={14} /> New database</button>
          <span className="muted" style={{ fontSize: 13 }}>{limitText}</span>
        </div>
      ))}
    </div>
  );
}
