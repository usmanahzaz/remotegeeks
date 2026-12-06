'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { browserSupportsWebAuthn, startAuthentication, startRegistration } from '@simplewebauthn/browser';
import { Icon } from '@/components/Icon';
import { Notice } from './forms';
import s from './panel.module.css';
import t from './two-factor.module.css';

/** Passkeys in the portal: the browser side of app/(frontend)/api/panel/passkeys/[action]/route.ts. */
async function call(action: string, body: unknown): Promise<Record<string, unknown>> {
  const res = await fetch(`/api/panel/passkeys/${action}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) throw new Error(typeof data.error === 'string' ? data.error : 'Something went wrong. Please try again.');
  return data;
}

/** What to tell people when the browser's passkey prompt doesn't finish. */
function promptProblem(err: unknown, what: 'add' | 'use') {
  const name = (err as { name?: string; cause?: { name?: string } })?.cause?.name ?? (err as { name?: string })?.name;
  if (name === 'NotAllowedError' || name === 'AbortError') return what === 'add' ? 'Passkey setup was cancelled.' : 'Passkey sign-in was cancelled.';
  if (name === 'InvalidStateError') return 'This device already has a passkey for your account.';
  return what === 'add' ? 'Your browser couldn’t create a passkey here. Try again, or use another browser.' : 'Your browser couldn’t use a passkey here. Try again, or sign in another way.';
}

/* ---------------- sign-in ---------------- */

export function PasskeySignIn({ next, secondStep = false, label = 'Sign in with a passkey' }: { next?: string; secondStep?: boolean; label?: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [supported, setSupported] = useState(true);
  useEffect(() => setSupported(browserSupportsWebAuthn()), []);
  if (!supported) return null;
  const go = async () => {
    setBusy(true);
    setError(undefined);
    try {
      const { options } = await call('login-options', { secondStep });
      let response;
      try { response = await startAuthentication({ optionsJSON: options as never }); } catch (err) { throw new Error(promptProblem(err, 'use')); }
      const r = await call('login', { response, next, secondStep });
      window.location.assign(typeof r.next === 'string' ? r.next : '/panel');
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setBusy(false);
    }
  };
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {error && <Notice tone="error">{error}</Notice>}
      <button type="button" className="btn btn--light btn--block" onClick={go} disabled={busy} aria-busy={busy}>
        {busy ? <><span className={s.spinner} aria-hidden="true" />Waiting for your passkey…</> : <><Icon name="lock" size={16} strokeWidth={2} />{label}</>}
      </button>
    </div>
  );
}

/* ---------------- settings ---------------- */

export type PasskeyRow = { id: number; name: string; added: string; lastUsed?: string; synced: boolean };

export function PasskeySettings({ passkeys }: { passkeys: PasskeyRow[] }) {
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [done, setDone] = useState<string>();
  const [supported, setSupported] = useState(true);
  useEffect(() => setSupported(browserSupportsWebAuthn()), []);

  const add = async (password: string) => {
    setBusy(true);
    setError(undefined);
    try {
      const { options } = await call('register-options', { password });
      let response;
      try { response = await startRegistration({ optionsJSON: options as never }); } catch (err) { throw new Error(promptProblem(err, 'add')); }
      const r = await call('register', { response });
      setDone(`Passkey added. Next time, choose “Sign in with a passkey”.`);
      setAdding(false);
      router.refresh();
      void r;
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };
  const remove = async (row: PasskeyRow) => {
    if (!window.confirm(`Remove “${row.name}”? You won’t be able to sign in with it any more.`)) return;
    setError(undefined);
    setDone(undefined);
    try {
      await call('remove', { id: row.id });
      setDone('Passkey removed.');
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <div>
      {done && <div style={{ marginBottom: 16 }}><Notice tone="ok">{done}</Notice></div>}
      {error && <div style={{ marginBottom: 16 }}><Notice tone="error">{error}</Notice></div>}
      <div className={t.status}>
        <span className={`${t.statusIcon} ${passkeys.length ? t.statusIconOn : ''}`}><Icon name="lock" size={20} strokeWidth={2} /></span>
        <div className={t.statusText}>
          <h3>{passkeys.length ? `${passkeys.length} passkey${passkeys.length === 1 ? '' : 's'}` : 'No passkeys yet'}</h3>
          <p>Sign in with your fingerprint, face or phone screen lock instead of typing your password and a code. Works with iPhone, Android, Mac, Windows and password managers.</p>
        </div>
      </div>

      {passkeys.length > 0 && (
        <ul className={t.keyList}>
          {passkeys.map((p) => (
            <li key={p.id}>
              <div>
                <strong>{p.name}</strong>
                <span className={t.small}>Added {p.added}{p.lastUsed ? ` · Last used ${p.lastUsed}` : ' · Not used yet'}{p.synced ? ' · Synced to your other devices' : ''}</span>
              </div>
              <button type="button" className="btn btn--light btn--sm" onClick={() => remove(p)}>Remove</button>
            </li>
          ))}
        </ul>
      )}

      {!supported && <p className={t.small} style={{ marginTop: 16 }}>This browser can’t create passkeys. Try an up-to-date Chrome, Safari, Edge or Firefox.</p>}
      {supported && !adding && (
        <div className={t.actions}>
          <button type="button" className="btn btn--dark btn--sm" onClick={() => { setAdding(true); setDone(undefined); }}>Add a passkey</button>
        </div>
      )}
      {supported && adding && (
        <form className={`fade-in ${t.confirm}`} onSubmit={(e) => { e.preventDefault(); void add(String(new FormData(e.currentTarget).get('password') ?? '')); }}>
          <p className={t.small} style={{ marginBottom: 12 }}>To add a passkey, confirm it’s you. Your browser will then ask you to use your fingerprint, face or screen lock.</p>
          <div className={t.inline}>
            <label className="field" htmlFor="passkey-password">
              <span className={s.fieldRow}><span>Your password</span></span>
              <input id="passkey-password" name="password" type="password" className="input" autoComplete="current-password" required autoFocus />
            </label>
            <button type="submit" className="btn btn--dark" disabled={busy} aria-busy={busy}>{busy ? <><span className={s.spinner} aria-hidden="true" />Waiting…</> : 'Continue'}</button>
            <button type="button" className="btn btn--light" onClick={() => { setAdding(false); setError(undefined); }}>Cancel</button>
          </div>
        </form>
      )}
    </div>
  );
}
