'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Icon } from '@/components/Icon';
import { saveSettings } from '@/lib/launchpad/actions';
import type { SettingsInput } from '@/lib/launchpad/manage';
import s from './portal.module.css';
import p from '@/components/panel/panel.module.css';

type Field = { key: keyof SettingsInput; label: string; hint?: string; placeholder?: string; type?: 'text' | 'number' | 'select' | 'toggle'; options?: string[]; disabled?: boolean; full?: boolean };

/** A settings card: edit fields, Save shows "Redeploy to apply". Used for Build & run and Networking. */
export function SettingsForm({ appRef, fields, initial, canManage, note }: { appRef: string; fields: Field[]; initial: SettingsInput; canManage: boolean; note?: string }) {
  const router = useRouter();
  const [values, setValues] = useState<SettingsInput>(initial);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const dirty = JSON.stringify(values) !== JSON.stringify(initial);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    start(async () => {
      setError(null);
      const changed = Object.fromEntries(Object.entries(values).filter(([k, v]) => v !== initial[k as keyof SettingsInput])) as SettingsInput;
      const r = await saveSettings(appRef, changed);
      if (!r.ok) return setError(r.error);
      setSaved(true);
      router.refresh();
    });
  };

  return (
    <form className={s.panelBody} onSubmit={submit}>
      {error && <div className={`${p.notice} ${p.noticeError}`} role="alert"><Icon name="close" size={16} />{error}</div>}
      {saved && !dirty && !error && <div className={`${p.notice} ${p.noticeOk}`} role="status"><Icon name="check" size={16} />Saved. Redeploy to apply the changes.</div>}
      <div className={s.grid2}>
        {fields.map((f) => {
          const v = values[f.key];
          const set = (val: string | number | boolean) => { setSaved(false); setValues((o) => ({ ...o, [f.key]: val })); };
          if (f.type === 'toggle') return (
            <label key={f.key} className={`${p.check} ${f.full ? s.fieldFull : ''}`} style={{ alignItems: 'flex-start' }}>
              <input type="checkbox" checked={!!v} disabled={!canManage || f.disabled} onChange={(e) => set(e.target.checked)} />
              <span><strong style={{ fontWeight: 600 }}>{f.label}</strong>{f.hint && <span className="muted" style={{ display: 'block', fontSize: 13 }}>{f.hint}</span>}</span>
            </label>
          );
          return (
            <label key={f.key} className={`field ${f.full ? s.fieldFull : ''}`}>
              {f.label}
              {f.type === 'select' ? (
                <select className="input" value={String(v ?? '')} disabled={!canManage || f.disabled} onChange={(e) => set(e.target.value)}>
                  {(f.options ?? []).map((o) => <option key={o} value={o}>{o}</option>)}
                </select>
              ) : (
                <input className="input" type={f.type === 'number' ? 'number' : 'text'} value={String(v ?? '')} placeholder={f.placeholder} disabled={!canManage || f.disabled}
                  onChange={(e) => set(f.type === 'number' ? Number(e.target.value) : e.target.value)} {...(f.type === 'number' ? { min: 1, max: 65535 } : {})} />
              )}
              {f.hint && <span className={p.fieldHint}>{f.hint}</span>}
            </label>
          );
        })}
      </div>
      {note && <p className="muted" style={{ fontSize: 13 }}>{note}</p>}
      {canManage && (
        <div className={s.actionsRow}>
          {dirty && <button type="button" className="btn btn--light btn--sm" onClick={() => setValues(initial)}>Reset</button>}
          <button type="submit" className="btn btn--dark btn--sm" disabled={pending || !dirty}>{pending ? 'Saving…' : 'Save changes'}</button>
        </div>
      )}
    </form>
  );
}
