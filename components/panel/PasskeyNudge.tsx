'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { browserSupportsWebAuthn, platformAuthenticatorIsAvailable } from '@simplewebauthn/browser';
import { Icon } from '@/components/Icon';
import { addPasskey, deviceUnlockName } from './Passkeys';
import s from './panel.module.css';
import x from './social.module.css';

const DISMISSED = 'rg-passkey-nudge-dismissed';

/**
 * "Sign in next time with Face ID / Touch ID": offered once, just after signing up or signing in (password, Google,
 * GitHub, LinkedIn) on an account with no passkey, on a device that has Face ID, Touch ID, Windows Hello or a phone
 * screen lock. The layout only renders it while the sign-in is fresh, which is also when no password is needed to add
 * one. "Not now" is remembered on this device.
 */
export function PasskeyNudge() {
  const router = useRouter();
  const [show, setShow] = useState(false);
  const [unlock, setUnlock] = useState('Face ID / Touch ID');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [done, setDone] = useState(false);

  useEffect(() => {
    let off = false;
    try { if (localStorage.getItem(DISMISSED)) return; } catch { /* private mode: still offer it */ }
    if (!browserSupportsWebAuthn()) return;
    void platformAuthenticatorIsAvailable().then((ok) => { if (ok && !off) { setUnlock(deviceUnlockName()); setShow(true); } }).catch(() => undefined);
    return () => { off = true; };
  }, []);

  const dismiss = () => {
    try { localStorage.setItem(DISMISSED, done ? 'added' : new Date().toISOString()); } catch { /* ignore */ }
    setShow(false);
    // Refreshing removes this card (the account now has a passkey), so only after the customer has seen "all set"
    if (done) router.refresh();
  };
  const turnOn = async () => {
    setBusy(true);
    setError(undefined);
    try {
      await addPasskey();
      setDone(true);
      try { localStorage.setItem(DISMISSED, 'added'); } catch { /* ignore */ }
      setTimeout(() => { setShow(false); router.refresh(); }, 6000);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  if (!show) return null;
  return (
    <aside className={`fade-in ${x.nudge}`} role="dialog" aria-labelledby="passkey-nudge-title">
      <button type="button" className={x.close} onClick={dismiss} aria-label="Close"><Icon name="close" size={16} strokeWidth={2} /></button>
      <span className={x.nudgeIcon}><Icon name={done ? 'check' : 'lock'} size={18} strokeWidth={2} /></span>
      <div className={x.nudgeBody}>
        {done ? (
          <>
            <h3 id="passkey-nudge-title">You’re all set</h3>
            <p style={{ marginBottom: 0 }}>Next time, choose “Sign in with a passkey” and use {unlock}. No password needed.</p>
          </>
        ) : (
          <>
            <h3 id="passkey-nudge-title">Sign in next time with {unlock}</h3>
            <p>Add a passkey to this device: one tap to sign in, nothing to remember, and nothing a fake site can steal.</p>
            {error && <p role="alert" style={{ color: 'var(--red, #b42318)' }}>{error}</p>}
            <div className={x.nudgeActions}>
              <button type="button" className="btn btn--dark btn--sm" onClick={turnOn} disabled={busy} aria-busy={busy}>
                {busy ? <><span className={s.spinner} aria-hidden="true" />Waiting…</> : `Use ${unlock}`}
              </button>
              <button type="button" className="btn btn--light btn--sm" onClick={dismiss}>Not now</button>
            </div>
          </>
        )}
      </div>
    </aside>
  );
}
