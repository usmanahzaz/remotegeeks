'use client';

import { useState, useTransition } from 'react';
import { Icon } from '@/components/Icon';
import { CopyButton } from '@/components/email/setup';
import { revealVariable } from '@/lib/launchpad/actions';
import s from './portal.module.css';

/**
 * The owner account a ready-made app (WordPress, …) made for itself: username, email and, on request, the password,
 * plus the one-click sign-in. The password is fetched only when asked for (each reveal is recorded).
 */
export function TemplateAccount({ appRef, name, href, user, email, signInUrl, passwordKey, note, live }: {
  appRef: string; name: string; href: string; user: string; email: string; signInUrl: string; passwordKey: string; note?: string | null; live: boolean;
}) {
  const [password, setPassword] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const reveal = () => start(async () => {
    setError(null);
    const r = await revealVariable(appRef, passwordKey);
    if (r.ok) setPassword(r.value); else setError(r.error);
  });
  return (
    <div>
      <div className={s.facts}>
        <div className={s.fact}><span>Sign-in page</span><strong><a href={signInUrl} target="_blank" rel="noreferrer noopener" className="link-inline">{signInUrl.replace(/^https:\/\//, '')}</a></strong></div>
        {user === email ? (
          <div className={s.fact}><span>Email</span><strong style={{ display: 'flex', alignItems: 'center', gap: 8 }}><code title={email}>{email}</code><CopyButton value={email} label="Copy email" /></strong></div>
        ) : (
          <>
            <div className={s.fact}><span>Username</span><strong style={{ display: 'flex', alignItems: 'center', gap: 8 }}><code>{user}</code><CopyButton value={user} label="Copy username" /></strong></div>
            {email && <div className={s.fact}><span>Email</span><strong title={email}>{email}</strong></div>}
          </>
        )}
        <div className={s.fact}>
          <span>Password</span>
          <strong style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {password ? <><code>{password}</code><CopyButton value={password} label="Copy password" /></> : <code aria-label="Hidden">••••••••••••</code>}
            <button type="button" className="btn btn--light btn--sm" disabled={pending} onClick={() => (password ? setPassword(null) : reveal())}>{password ? 'Hide' : pending ? 'Loading…' : 'Show'}</button>
          </strong>
        </div>
      </div>
      <div style={{ padding: '14px 20px 18px', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12, borderTop: '1px solid var(--line)' }}>
        {live
          ? <a className="btn btn--dark btn--sm" href={href} target="_blank" rel="noreferrer noopener">Open {name} admin <Icon name="arrow" size={13} /></a>
          : <span className="btn btn--dark btn--sm" aria-disabled="true" style={{ opacity: 0.5 }}>Open {name} admin</span>}
        <small style={{ color: 'var(--muted)', flex: '1 1 260px' }}>
          The button signs you in without a password. These are the details {name} was set up with; {note ?? `if you change the password inside ${name}, the one shown here stops working.`}
        </small>
        {error && <small role="alert" style={{ color: 'var(--danger, #b42318)' }}>{error}</small>}
      </div>
    </div>
  );
}
