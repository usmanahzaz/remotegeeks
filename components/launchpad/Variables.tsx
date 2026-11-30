'use client';

import { useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Icon } from '@/components/Icon';
import { importDotEnv, revealVariable, saveVariables } from '@/lib/launchpad/actions';
import s from './portal.module.css';
import p from '@/components/panel/panel.module.css';

type Row = { id: number; key: string; isBuildTime: boolean; source: string };

const KEY = /^[A-Za-z_][A-Za-z0-9_]{0,127}$/;

/** Environment variables: masked by default, reveal on click, add/edit/delete, bulk edit and .env import. */
export function Variables({ appRef, rows, canManage }: { appRef: string; rows: Row[]; canManage: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [revealed, setRevealed] = useState<Record<string, string>>({});
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState({ key: '', value: '', isBuildTime: false });
  const [adding, setAdding] = useState(false);
  const [bulk, setBulk] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);

  const done = (msg: string) => { setNotice(msg); setError(null); setEditing(null); setAdding(false); setBulk(null); setDraft({ key: '', value: '', isBuildTime: false }); router.refresh(); };

  const reveal = (key: string) => start(async () => {
    if (revealed[key] !== undefined) return setRevealed(({ [key]: _, ...rest }) => rest);
    const r = await revealVariable(appRef, key);
    if (r.ok) setRevealed((m) => ({ ...m, [key]: r.value })); else setError(r.error);
  });

  const save = (original?: string) => start(async () => {
    const key = draft.key.trim();
    if (!KEY.test(key)) return setError('Use letters, numbers and underscores for the name, not starting with a number.');
    if (!original && rows.some((r) => r.key === key)) return setError(`${key} already exists. Edit it instead.`);
    const r = await saveVariables(appRef, [{ key, value: draft.value, isBuildTime: draft.isBuildTime }], original && original !== key ? [original] : []);
    if (!r.ok) return setError(r.error);
    setRevealed(({ [original ?? key]: _, ...rest }) => rest);
    done(`${key} saved.`);
  });

  const remove = (key: string) => {
    if (!confirm(`Delete ${key}? Your app loses it on the next deploy.`)) return;
    start(async () => { const r = await saveVariables(appRef, [], [key]); if (r.ok) done(`${key} deleted.`); else setError(r.error); });
  };

  const openBulk = () => start(async () => {
    // Bulk edit shows real values, so each one is revealed (and audited) first
    const lines: string[] = [];
    for (const row of rows.filter((x) => x.source === 'user')) {
      const r = revealed[row.key] !== undefined ? { ok: true as const, value: revealed[row.key] } : await revealVariable(appRef, row.key);
      if (!r.ok) return setError(r.error);
      lines.push(`${row.key}=${/[\s#"']/.test(r.value) ? JSON.stringify(r.value) : r.value}`);
    }
    setBulk(lines.join('\n'));
  });

  const saveBulk = () => start(async () => {
    const r = await importDotEnv(appRef, bulk ?? '');
    if (!r.ok) return setError(r.error);
    // Lines removed in bulk edit are deleted
    const kept = new Set((bulk ?? '').split(/\r?\n/).map((l) => /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/.exec(l.trim())?.[1]).filter(Boolean));
    const gone = rows.filter((x) => x.source === 'user' && !kept.has(x.key)).map((x) => x.key);
    if (gone.length) { const d = await saveVariables(appRef, [], gone); if (!d.ok) return setError(d.error); }
    done(`Saved ${r.count} variable${r.count === 1 ? '' : 's'}${gone.length ? `, deleted ${gone.length}` : ''}.${r.errors.length ? ` Skipped: ${r.errors.join('; ')}` : ''}`);
  });

  const importFile = (f: File) => {
    if (f.size > 200_000) return setError('That file is too large (200 KB maximum).');
    f.text().then((text) => start(async () => {
      const r = await importDotEnv(appRef, text);
      if (!r.ok) return setError(r.error);
      done(`Imported ${r.count} variable${r.count === 1 ? '' : 's'} from ${f.name}.${r.errors.length ? ` Skipped: ${r.errors.join('; ')}` : ''}`);
    }));
  };

  const editor = (original?: string) => (
    <div className={s.envEdit}>
      <div className={s.envRow}>
        <input className="input" value={draft.key} placeholder="NAME" aria-label="Variable name" autoFocus={!original} onChange={(e) => setDraft((d) => ({ ...d, key: e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, '_') }))} />
        <input className="input" value={draft.value} placeholder="Value" aria-label="Variable value" autoComplete="off" autoFocus={!!original} onChange={(e) => setDraft((d) => ({ ...d, value: e.target.value }))} onKeyDown={(e) => e.key === 'Enter' && save(original)} />
        <span />
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <label className={p.check} style={{ fontSize: 13 }}><input type="checkbox" checked={draft.isBuildTime} onChange={(e) => setDraft((d) => ({ ...d, isBuildTime: e.target.checked }))} /> Also available while building</label>
        <span style={{ marginLeft: 'auto', display: 'flex', gap: 8 }}>
          <button type="button" className="btn btn--light btn--sm" onClick={() => { setEditing(null); setAdding(false); }}>Cancel</button>
          <button type="button" className="btn btn--dark btn--sm" disabled={pending} onClick={() => save(original)}>Save</button>
        </span>
      </div>
    </div>
  );

  return (
    <div className={s.panelBody}>
      {error && <div className={`${p.notice} ${p.noticeError}`} role="alert"><Icon name="close" size={16} />{error}</div>}
      {notice && !error && <div className={`${p.notice} ${p.noticeOk}`} role="status"><Icon name="check" size={16} />{notice}</div>}

      {bulk !== null ? (
        <>
          <p className="muted" style={{ fontSize: 13 }}>One variable per line, as <code>NAME=value</code>. Lines you remove are deleted. Database connections aren’t shown here.</p>
          <textarea className={`input ${s.bulk}`} value={bulk} onChange={(e) => setBulk(e.target.value)} rows={Math.min(18, Math.max(6, bulk.split('\n').length + 1))} spellCheck={false} aria-label="Variables in .env format" />
          <div className={s.actionsRow}>
            <button type="button" className="btn btn--light btn--sm" onClick={() => setBulk(null)}>Cancel</button>
            <button type="button" className="btn btn--dark btn--sm" disabled={pending} onClick={saveBulk}>Save all</button>
          </div>
        </>
      ) : (
        <>
          {rows.length === 0 && !adding && <p className="muted" style={{ fontSize: 14 }}>No variables yet. Add API keys, secrets and settings your app reads from its environment. Values are encrypted.</p>}
          {rows.length > 0 && (
            <div className={s.envList}>
              {rows.map((r) => editing === r.key ? <div key={r.id}>{editor(r.key)}</div> : (
                <div key={r.id} className={s.envItem}>
                  <code className={s.envKey}>{r.key}</code>
                  <code className={s.envVal}>{revealed[r.key] !== undefined ? (revealed[r.key] || <em>(empty)</em>) : '••••••••••••'}</code>
                  <span className={s.envTags}>
                    {r.source === 'database' && <span className={s.tagSoft}>Database</span>}
                    {r.isBuildTime && <span className={s.tagSoft}>Build</span>}
                  </span>
                  <span className={s.envBtns}>
                    {canManage && <button type="button" className={s.textBtn} aria-label={revealed[r.key] !== undefined ? `Hide ` : `Show `} onClick={() => reveal(r.key)} disabled={pending}>{revealed[r.key] !== undefined ? "Hide" : "Show"}</button>}
                    {canManage && r.source !== 'database' && <button type="button" className={s.iconBtn} aria-label={`Edit ${r.key}`} disabled={pending} onClick={() => start(async () => {
                      const v = revealed[r.key] !== undefined ? { ok: true as const, value: revealed[r.key] } : await revealVariable(appRef, r.key);
                      if (!v.ok) return setError(v.error);
                      setDraft({ key: r.key, value: v.value, isBuildTime: r.isBuildTime });
                      setEditing(r.key); setAdding(false);
                    })}><Icon name="sliders" size={14} /></button>}
                    {canManage && r.source !== 'database' && <button type="button" className={s.iconBtn} aria-label={`Delete ${r.key}`} onClick={() => remove(r.key)} disabled={pending}><Icon name="close" size={14} /></button>}
                  </span>
                </div>
              ))}
            </div>
          )}
          {adding && editor()}
          {canManage && (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {!adding && <button type="button" className="btn btn--dark btn--sm" onClick={() => { setAdding(true); setEditing(null); setDraft({ key: '', value: '', isBuildTime: false }); }}><Icon name="plus" size={14} /> Add variable</button>}
              <button type="button" className="btn btn--light btn--sm" onClick={openBulk} disabled={pending}>Bulk edit</button>
              <button type="button" className="btn btn--light btn--sm" onClick={() => file.current?.click()} disabled={pending}><Icon name="file" size={14} /> Import .env</button>
              <input ref={file} type="file" accept=".env,.txt,text/plain" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) importFile(f); e.target.value = ''; }} />
            </div>
          )}
        </>
      )}
    </div>
  );
}
