'use client';

import { useActionState } from 'react';
import { Icon } from '@/components/Icon';
import type { Provider } from '@/lib/auth/social';
import { disconnectProvider, setFirstPassword, type MethodsState } from '@/lib/panel/social-actions';
import { Notice, Submit } from './forms';
import { ProviderMark, SocialButtons } from './SocialButtons';
import s from './panel.module.css';
import t from './two-factor.module.css';
import x from './social.module.css';

const LABEL: Record<Provider, string> = { google: 'Google', github: 'GitHub', linkedin: 'LinkedIn' };

export type MethodRow = { provider: Provider; email?: string | null; linkedOn?: string };

/**
 * Settings → Sign-in methods: password, passkeys, and Google / GitHub / LinkedIn (connect and disconnect).
 * The last remaining way to sign in can't be removed (checked again on the server).
 */
export function SignInMethods({ enabled, linked, hasPassword, passkeys, notice }: { enabled: Provider[]; linked: MethodRow[]; hasPassword: boolean; passkeys: number; notice?: { tone: 'ok' | 'error'; text: string } }) {
  const [state, action] = useActionState<MethodsState, FormData>(disconnectProvider, {});
  const total = (hasPassword ? 1 : 0) + passkeys + linked.length;
  // Linked providers stay listed even if their keys were later removed (they can still be disconnected)
  const rows = [...new Set<Provider>([...enabled, ...linked.map((l) => l.provider)])];
  return (
    <div>
      {notice && !state.message && !state.error && <div style={{ marginBottom: 16 }}><Notice tone={notice.tone}>{notice.text}</Notice></div>}
      {state.error && <div style={{ marginBottom: 16 }}><Notice tone="error">{state.error}</Notice></div>}
      {state.message && <div style={{ marginBottom: 16 }}><Notice tone="ok">{state.message}</Notice></div>}
      <ul className={x.methods}>
        <li>
          <div className={x.method}>
            <span className={x.methodIcon}><Icon name="lock" size={16} strokeWidth={2} /></span>
            <div className={x.methodText}><strong>Email and password</strong><span>{hasPassword ? 'Set' : 'No password yet. Set one below to sign in with your email too.'}</span></div>
          </div>
        </li>
        <li>
          <div className={x.method}>
            <span className={x.methodIcon}><Icon name="shield" size={16} strokeWidth={2} /></span>
            <div className={x.methodText}><strong>Passkeys</strong><span>{passkeys ? `${passkeys} on your devices` : 'None yet'}</span></div>
          </div>
          <a href="#passkeys" className="btn btn--light btn--sm">{passkeys ? 'Manage' : 'Add one'}</a>
        </li>
        {rows.map((p) => {
          const l = linked.find((r) => r.provider === p);
          return (
            <li key={p}>
              <div className={x.method}>
                <span className={x.methodIcon}><ProviderMark provider={p} size={16} /></span>
                <div className={x.methodText}>
                  <strong>{LABEL[p]}</strong>
                  <span>{l ? <><b className={x.on}>Connected</b>{l.email ? ` · ${l.email}` : ''}{l.linkedOn ? ` · since ${l.linkedOn}` : ''}</> : 'Not connected'}</span>
                </div>
              </div>
              {l ? (
                <form action={action}>
                  <input type="hidden" name="provider" value={p} />
                  {total > 1 ? <Submit variant="light" block={false} pendingLabel="Disconnecting…">Disconnect</Submit> : <span className={t.small}>Your only way to sign in</span>}
                </form>
              ) : enabled.includes(p) ? (
                <SocialButtons providers={[p]} from="settings" mode="link" next="/panel/settings" verb="Connect" size="sm" />
              ) : null}
            </li>
          );
        })}
      </ul>
      {!hasPassword && <SetPassword reauthProviders={linked.map((l) => l.provider).filter((p) => enabled.includes(p))} />}
    </div>
  );
}

function SetPassword({ reauthProviders }: { reauthProviders: Provider[] }) {
  const [state, action] = useActionState<MethodsState & { needs?: 'reauth' }, FormData>(setFirstPassword, {});
  if (state.ok) return <div style={{ marginTop: 16 }}><Notice tone="ok">{state.message}</Notice></div>;
  return (
    <div id="password" className={t.confirm}>
      <p className={t.small} style={{ marginBottom: 12 }}>Set a password to also sign in with your email address. Use at least 10 characters.</p>
      {state.error && !state.needs && <div style={{ marginBottom: 12 }}><Notice tone="error">{state.error}</Notice></div>}
      {state.needs === 'reauth' ? (
        <>
          <p className={t.small} style={{ marginBottom: 12 }}>You signed in a while ago. Confirm it’s you first, then set your password.</p>
          <SocialButtons providers={reauthProviders} from="settings" mode="reauth" next="/panel/settings#password" verb="Confirm with" size="sm" />
        </>
      ) : (
        <form action={action} className={t.inline}>
          <label className="field" htmlFor="first-password">
            <span className={s.fieldRow}><span>New password</span></span>
            <input id="first-password" name="password" type="password" className="input" autoComplete="new-password" minLength={10} maxLength={200} required />
          </label>
          <Submit block={false} pendingLabel="Saving…">Set password</Submit>
        </form>
      )}
    </div>
  );
}
