'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useActionState, useEffect, useState, useTransition } from 'react';
import { Icon } from '@/components/Icon';
import { Notice, Submit } from './forms';
import {
  confirmTwoFactorSetup, regenerateRecoveryCodes, resendSignInCode, sendManageCode, startAppSetup, startEmailSetup,
  submitSignInCode, turnOffTwoFactor, type AppSetup, type TwoFactorFormState,
} from '@/lib/panel/two-factor-actions';
import s from './panel.module.css';
import t from './two-factor.module.css';

const initial: TwoFactorFormState = {};
type Method = 'app' | 'email';
type Kind = Method | 'recovery';

/** The code box: 6 digits (app/email) or a recovery code. */
function CodeInput({ kind, autoFocus = true }: { kind: Kind; autoFocus?: boolean }) {
  const recovery = kind === 'recovery';
  return (
    <label className="field" htmlFor={`code-${kind}`}>
      <span className={s.fieldRow}><span>{recovery ? 'Recovery code' : kind === 'app' ? 'Code from your app' : 'Code from the email'}</span></span>
      <input
        key={kind}
        id={`code-${kind}`}
        name="code"
        className={`input ${recovery ? t.codeText : t.code}`}
        inputMode={recovery ? 'text' : 'numeric'}
        autoComplete={recovery ? 'off' : 'one-time-code'}
        pattern={recovery ? undefined : '[0-9 ]*'}
        maxLength={recovery ? 14 : 7}
        placeholder={recovery ? 'xxxx-xxxx-xx' : '123456'}
        spellCheck={false}
        autoCapitalize="off"
        required
        autoFocus={autoFocus}
      />
    </label>
  );
}

/* ---------------- sign-in: second step ---------------- */

export function SignInCodeForm({ method, email, next }: { method: Method; email: string; next?: string }) {
  const [kind, setKind] = useState<Kind>(method);
  const [state, action] = useActionState(submitSignInCode, initial);
  const [resent, resend] = useActionState(resendSignInCode, initial);
  if (state.step === 'done') {
    return (
      <>
        <Notice tone="error">{state.error}</Notice>
        <Link href={next ? `/panel/login?next=${encodeURIComponent(next)}` : '/panel/login'} className="btn btn--dark btn--block">Sign in again</Link>
      </>
    );
  }
  return (
    <>
      {state.error && <Notice tone="error">{state.error}</Notice>}
      {!state.error && resent.error && <Notice tone="error">{resent.error}</Notice>}
      {!state.error && resent.message && kind === 'email' && <Notice tone={resent.ok ? 'ok' : 'info'}>{resent.message}</Notice>}
      <p className={s.authLead} style={{ marginTop: 0 }}>
        {kind === 'app' && 'Open your authenticator app and enter the 6-digit code for RemoteGeeks.'}
        {kind === 'email' && <>We sent a 6-digit code to <strong>{email}</strong>. It works for 10 minutes.</>}
        {kind === 'recovery' && 'Enter one of the recovery codes you saved when you turned on two-step sign-in. Each code works once.'}
      </p>
      <form action={action} className={s.form} noValidate>
        <input type="hidden" name="kind" value={kind} />
        <input type="hidden" name="next" value={next ?? '/panel'} />
        <CodeInput kind={kind} />
        <Submit pendingLabel="Checking…">Continue</Submit>
      </form>
      <div className={t.switches}>
        {kind === 'email' && (
          <form action={resend}><span>Didn’t get it? Check spam, or <button type="submit" className={s.linkBtn}>send a new code</button>.</span></form>
        )}
        {kind !== 'recovery'
          ? <button type="button" className={s.linkBtn} onClick={() => setKind('recovery')}>Use a recovery code</button>
          : <button type="button" className={s.linkBtn} onClick={() => setKind(method)}>{method === 'app' ? 'Use your authenticator app' : 'Use the emailed code'}</button>}
      </div>
    </>
  );
}

/* ---------------- Security settings ---------------- */

function RecoveryCodes({ codes, onDone }: { codes: string[]; onDone: () => void }) {
  const [copied, setCopied] = useState(false);
  const text = `RemoteGeeks recovery codes\nEach code works once. Keep them somewhere safe.\n\n${codes.join('\n')}\n`;
  const download = () => {
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: 'remotegeeks-recovery-codes.txt' });
    a.click();
    URL.revokeObjectURL(url);
  };
  return (
    <div className="fade-in">
      <Notice tone="ok">Save these recovery codes now. You won’t see them again.</Notice>
      <p className={t.small} style={{ marginTop: 12 }}>If you lose your phone or can’t get your code, each of these codes lets you sign in once. Store them in a password manager or print them.</p>
      <ul className={t.codes}>{codes.map((c) => <li key={c}>{c}</li>)}</ul>
      <div className={t.actions} style={{ marginTop: 0 }}>
        <button type="button" className="btn btn--light btn--sm" onClick={() => { void navigator.clipboard.writeText(text).then(() => setCopied(true)); }}>{copied ? 'Copied' : 'Copy codes'}</button>
        <button type="button" className="btn btn--light btn--sm" onClick={download}>Download</button>
        <button type="button" className="btn btn--dark btn--sm" onClick={onDone}>I’ve saved them</button>
      </div>
    </div>
  );
}

function AppSetupPanel({ setup, onCancel, onCodes }: { setup: AppSetup; onCancel: () => void; onCodes: (codes: string[]) => void }) {
  const [state, action] = useActionState(async (prev: TwoFactorFormState, fd: FormData) => {
    const r = await confirmTwoFactorSetup(prev, fd);
    if (r.recoveryCodes) onCodes(r.recoveryCodes);
    return r;
  }, initial);
  return (
    <div className="fade-in">
      <div className={t.setup}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className={t.qr} src={setup.qr} alt="QR code to add RemoteGeeks to your authenticator app" />
        <ol className={t.steps}>
          <li>Open an authenticator app on your phone, such as Google Authenticator, Microsoft Authenticator or 1Password.</li>
          <li>Add an account and scan this QR code.</li>
          <li>Can’t scan it? Enter this key instead: <span className={t.key}>{setup.key}</span></li>
          <li>Type the 6-digit code the app shows.</li>
        </ol>
      </div>
      <form action={action} className={`${s.form} ${t.confirm}`} noValidate>
        {state.error && <Notice tone="error">{state.error}</Notice>}
        <input type="hidden" name="method" value="app" />
        <div className={t.inline}>
          <CodeInput kind="app" />
          <Submit block={false} pendingLabel="Checking…">Turn on</Submit>
          <button type="button" className="btn btn--light" onClick={onCancel}>Cancel</button>
        </div>
      </form>
    </div>
  );
}

function EmailSetupPanel({ sentTo, onCancel, onCodes }: { sentTo: string; onCancel: () => void; onCodes: (codes: string[]) => void }) {
  const [state, action] = useActionState(async (prev: TwoFactorFormState, fd: FormData) => {
    const r = await confirmTwoFactorSetup(prev, fd);
    if (r.recoveryCodes) onCodes(r.recoveryCodes);
    return r;
  }, initial);
  return (
    <form action={action} className={`fade-in ${s.form}`} noValidate>
      <Notice tone="info">{sentTo}</Notice>
      {state.error && <Notice tone="error">{state.error}</Notice>}
      <input type="hidden" name="method" value="email" />
      <div className={t.inline}>
        <CodeInput kind="email" />
        <Submit block={false} pendingLabel="Checking…">Turn on</Submit>
        <button type="button" className="btn btn--light" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}

/** Asks for a current code before a change (new recovery codes, turning off). */
function ConfirmWithCode({ method, purpose, onCancel, onCodes, onOff }: { method: Method; purpose: 'regen' | 'off'; onCancel: () => void; onCodes: (codes: string[]) => void; onOff: () => void }) {
  const [kind, setKind] = useState<Kind>(method);
  const [state, action] = useActionState(async (prev: TwoFactorFormState, fd: FormData) => {
    const r = purpose === 'regen' ? await regenerateRecoveryCodes(prev, fd) : await turnOffTwoFactor(prev, fd);
    if (r.recoveryCodes) onCodes(r.recoveryCodes);
    if (r.ok && purpose === 'off') onOff();
    return r;
  }, initial);
  const [mail, sendMail] = useActionState(sendManageCode, initial);
  return (
    <div className={`fade-in ${t.confirm}`}>
      <p className={t.small} style={{ marginBottom: 12 }}>
        {purpose === 'off' ? 'To turn off two-step sign-in, confirm it’s you. ' : 'Your old recovery codes will stop working. To continue, confirm it’s you. '}
        {kind === 'app' && 'Enter the code from your authenticator app.'}
        {kind === 'email' && 'Enter the code we email you.'}
        {kind === 'recovery' && 'Enter one of your recovery codes.'}
      </p>
      {kind === 'email' && (mail.message ? <Notice tone={mail.ok ? 'ok' : 'info'}>{mail.message}</Notice> : (
        <form action={sendMail} style={{ marginBottom: 12 }}><Submit block={false} variant="light" pendingLabel="Sending…">Email me a code</Submit></form>
      ))}
      {mail.error && <Notice tone="error">{mail.error}</Notice>}
      <form action={action} className={s.form} noValidate>
        {state.error && <Notice tone="error">{state.error}</Notice>}
        <input type="hidden" name="kind" value={kind} />
        <div className={t.inline}>
          <CodeInput kind={kind} autoFocus={kind !== 'email'} />
          <Submit block={false} variant={purpose === 'off' ? 'accent' : 'dark'} pendingLabel="Checking…">{purpose === 'off' ? 'Turn off' : 'Create new codes'}</Submit>
          <button type="button" className="btn btn--light" onClick={onCancel}>Cancel</button>
        </div>
      </form>
      <p className={t.small} style={{ marginTop: 10 }}>
        {kind !== 'recovery'
          ? <button type="button" className={s.linkBtn} onClick={() => setKind('recovery')}>Use a recovery code instead</button>
          : <button type="button" className={s.linkBtn} onClick={() => setKind(method)}>{method === 'app' ? 'Use your authenticator app instead' : 'Use an emailed code instead'}</button>}
      </p>
    </div>
  );
}

type View = { v: 'status' } | { v: 'app'; setup: AppSetup } | { v: 'email'; sentTo: string } | { v: 'codes'; codes: string[] } | { v: 'regen' } | { v: 'off' };

/** `enabledOn` is already formatted on the server (a date formatted in the browser could differ from the server's render). */
export function SecuritySettings({ method, recoveryLeft, enabledOn, notice }: { method: 'off' | Method; recoveryLeft: number; enabledOn?: string; notice?: string }) {
  const router = useRouter();
  const [view, setView] = useState<View>({ v: 'status' });
  const [error, setError] = useState<string>();
  const [offDone, setOffDone] = useState(false);
  const [pending, start] = useTransition();
  const showCodes = (codes: string[]) => setView({ v: 'codes', codes });
  useEffect(() => { if (notice) document.getElementById('security')?.scrollIntoView({ block: 'start' }); }, [notice]);
  const back = () => { setError(undefined); setView({ v: 'status' }); router.refresh(); };

  if (view.v === 'codes') return <RecoveryCodes codes={view.codes} onDone={back} />;

  const on = method !== 'off';
  return (
    <div>
      {notice && view.v === 'status' && <div style={{ marginBottom: 16 }}><Notice tone="info">{notice}</Notice></div>}
      {offDone && method === 'off' && view.v === 'status' && <div style={{ marginBottom: 16 }}><Notice tone="ok">Two-step sign-in is off.</Notice></div>}
      {error && <div style={{ marginBottom: 16 }}><Notice tone="error">{error}</Notice></div>}
      <div className={t.status}>
        <span className={`${t.statusIcon} ${on ? t.statusIconOn : ''}`}><Icon name={on ? 'shield' : 'lock'} size={20} strokeWidth={2} /></span>
        <div className={t.statusText}>
          <h3>{on ? `On · ${method === 'app' ? 'Authenticator app' : 'Email codes'}` : 'Off'}</h3>
          <p>
            {on
              ? <>Signing in needs your password and {method === 'app' ? 'a code from your authenticator app' : 'a code we email you'}.{' '}
                  {recoveryLeft} of 10 recovery codes left.{enabledOn ? ` Turned on ${enabledOn}.` : ''}</>
              : 'Add a second step to signing in, so a stolen password isn’t enough to get into your account.'}
          </p>
        </div>
      </div>

      {!on && view.v === 'status' && (
        <div className={t.options}>
          <div className={t.option}>
            <h4>Authenticator app <span className={t.tag}>Recommended</span></h4>
            <p>Get codes from an app on your phone, such as Google Authenticator, Microsoft Authenticator or 1Password. Works without signal.</p>
            <div>
              <button type="button" className="btn btn--dark btn--sm" disabled={pending} onClick={() => start(async () => {
                setError(undefined);
                const r = await startAppSetup();
                if (r.error || !r.qr) setError(r.error ?? 'Something went wrong. Please try again.');
                else setView({ v: 'app', setup: r });
              })}>{pending ? 'Starting…' : 'Set up app'}</button>
            </div>
          </div>
          <div className={t.option}>
            <h4>Email codes</h4>
            <p>We email you a 6-digit code each time you sign in. Easy, but only as safe as your email account.</p>
            <div>
              <button type="button" className="btn btn--light btn--sm" disabled={pending} onClick={() => start(async () => {
                setError(undefined);
                const r = await startEmailSetup();
                if (r.error) setError(r.error);
                else setView({ v: 'email', sentTo: r.message ?? 'We sent you a code.' });
              })}>{pending ? 'Sending…' : 'Use email codes'}</button>
            </div>
          </div>
        </div>
      )}

      {!on && view.v === 'app' && <div style={{ marginTop: 20 }}><AppSetupPanel setup={view.setup} onCancel={back} onCodes={showCodes} /></div>}
      {!on && view.v === 'email' && <div style={{ marginTop: 20 }}><EmailSetupPanel sentTo={view.sentTo} onCancel={back} onCodes={showCodes} /></div>}

      {on && view.v === 'status' && (
        <div className={t.actions}>
          <button type="button" className="btn btn--light btn--sm" onClick={() => setView({ v: 'regen' })}>New recovery codes</button>
          <button type="button" className="btn btn--light btn--sm" onClick={() => setView({ v: 'off' })}>Turn off</button>
        </div>
      )}
      {on && (view.v === 'regen' || view.v === 'off') && (
        <ConfirmWithCode key={view.v} method={method} purpose={view.v} onCancel={back} onCodes={showCodes} onOff={() => { setOffDone(true); setView({ v: 'status' }); router.refresh(); }} />
      )}
    </div>
  );
}
