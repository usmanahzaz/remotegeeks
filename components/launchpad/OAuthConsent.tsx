'use client';

import { useState, useTransition } from 'react';
import { Icon } from '@/components/Icon';
import { approveConnection, denyConnection } from '@/lib/launchpad/oauth/actions';
import s from '@/components/panel/panel.module.css';

const LABELS: Record<string, string> = {
  read: 'See your apps, deployments, logs and variable names',
  deploy: 'Deploy, restart, stop and roll back apps',
  configure: 'Change environment variables and settings',
  domains: 'Add and remove custom domains',
};

/**
 * "Allow <app> to use Launchpad?" The return address is shown because an app's name is whatever it registered with;
 * where you'll be sent back to is the part that can't be faked.
 */
export function OAuthConsent({ appName, returnHost, accounts, scopes, query, email }: { appName: string; returnHost: string; accounts: { id: number; name: string }[]; scopes: string[]; query: string; email: string }) {
  const [account, setAccount] = useState(accounts[0].id);
  const [chosen, setChosen] = useState<string[]>(scopes);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const go = (fn: () => Promise<{ ok: true; url: string } | { ok: false; error: string }>) => start(async () => {
    setError(null);
    const r = await fn();
    if (!r.ok) return setError(r.error);
    window.location.href = r.url; // the app's own address (not a form post, so the site's form-action policy doesn't block it)
  });

  return (
    <>
      <h1 className={s.authTitle}>Connect {appName}</h1>
      <p className={s.authLead}><strong>{appName}</strong> wants to use your RemoteGeeks Launchpad. You’re signed in as {email}.</p>
      {error && <div className={`${s.notice} ${s.noticeError}`} role="alert"><Icon name="close" size={16} />{error}</div>}
      <div className={s.form}>
        {accounts.length > 1 && (
          <label className="field">Account
            <select className="input" value={account} onChange={(e) => setAccount(Number(e.target.value))}>
              {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </label>
        )}
        <fieldset style={{ border: 0, padding: 0, margin: 0, display: 'grid', gap: 10 }}>
          <legend style={{ fontWeight: 600, marginBottom: 8 }}>It will be able to</legend>
          {scopes.map((sc) => (
            <label key={sc} className={s.check}>
              <input type="checkbox" checked={chosen.includes(sc)} disabled={sc === 'read' || pending} onChange={(e) => setChosen((l) => (e.target.checked ? [...l, sc] : l.filter((x) => x !== sc)))} /> {LABELS[sc] ?? sc}
            </label>
          ))}
        </fieldset>
        <p className="muted" style={{ fontSize: 13.5, margin: 0 }}>
          After you allow it, you’ll go back to <strong>{returnHost}</strong>. Only allow apps you trust. You can disconnect it any time in Launchpad → AI tools. It never sees your password.
        </p>
        <div style={{ display: 'flex', gap: 10 }}>
          <button type="button" className="btn btn--dark" disabled={pending} onClick={() => go(() => approveConnection(query, account, chosen))}>{pending ? <span className={s.spinner} /> : null} Allow</button>
          <button type="button" className="btn btn--light" disabled={pending} onClick={() => go(() => denyConnection(query))}>Cancel</button>
        </div>
      </div>
    </>
  );
}
