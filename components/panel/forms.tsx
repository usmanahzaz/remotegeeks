'use client';

import Link from 'next/link';
import { useActionState, useEffect, useRef, useState, type ReactNode } from 'react';
import { useFormStatus } from 'react-dom';
import { Icon } from '@/components/Icon';
import type { FormState } from '@/lib/panel/actions';
import {
  changePassword,
  logIn,
  requestPasswordReset,
  resendVerification,
  resetPassword,
  signUp,
  updateOrganisation,
  updateProfile,
} from '@/lib/panel/actions';
import s from './panel.module.css';

/* ---------------- primitives ---------------- */

export function Submit({ children, pendingLabel, variant = 'dark', block = true }: { children: ReactNode; pendingLabel?: string; variant?: 'dark' | 'accent' | 'light'; block?: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={`btn btn--${variant} ${block ? 'btn--block' : ''}`} disabled={pending} aria-busy={pending} style={{ opacity: pending ? 0.8 : 1 }}>
      {pending ? (<><span className={s.spinner} aria-hidden="true" />{pendingLabel ?? 'Working…'}</>) : children}
    </button>
  );
}

export function Notice({ tone, children }: { tone: 'error' | 'ok' | 'info'; children: ReactNode }) {
  const cls = tone === 'error' ? s.noticeError : tone === 'ok' ? s.noticeOk : s.noticeInfo;
  return (
    <div className={`fade-in ${s.notice} ${cls}`} role={tone === 'error' ? 'alert' : 'status'}>
      <Icon name={tone === 'ok' ? 'check' : tone === 'error' ? 'shield' : 'sparkle'} size={16} strokeWidth={2} />
      <span>{children}</span>
    </div>
  );
}

type FieldProps = {
  name: string;
  label: string;
  type?: string;
  defaultValue?: string;
  error?: string;
  hint?: ReactNode;
  autoComplete?: string;
  placeholder?: string;
  required?: boolean;
  readOnly?: boolean;
  autoFocus?: boolean;
  onInput?: (ev: React.FormEvent<HTMLInputElement>) => void;
};

/** Server errors stay until the visitor edits that field again. */
function useLiveError(error?: string) {
  const [dismissed, setDismissed] = useState<string | undefined>();
  const [seen, setSeen] = useState(error);
  if (error !== seen) { setSeen(error); setDismissed(undefined); }
  return { shown: error && dismissed !== error ? error : undefined, clear: () => error && setDismissed(error) };
}

export function Field({ name, label, type = 'text', defaultValue, error: serverError, hint, readOnly, ...rest }: FieldProps) {
  const id = `f-${name}`;
  const { shown: error, clear } = useLiveError(serverError);
  return (
    <label className="field" htmlFor={id}>
      <span className={s.fieldRow}><span>{label}</span>{hint && <span className={s.fieldHint}>{hint}</span>}</span>
      <input
        id={id}
        name={name}
        type={type}
        defaultValue={defaultValue}
        readOnly={readOnly}
        onChange={clear}
        aria-invalid={!!error}
        aria-describedby={error ? `${id}-err` : undefined}
        className={`input ${error ? s.inputError : ''} ${readOnly ? s.readonly : ''}`}
        {...rest}
      />
      {error && <span id={`${id}-err`} className={`fade-in ${s.fieldError}`}>{error}</span>}
    </label>
  );
}

/** Password input with show/hide and an optional strength meter. */
export function PasswordField({ name, label, error: serverError, hint, autoComplete, meter = false, autoFocus }: FieldProps & { meter?: boolean }) {
  const { shown: error, clear } = useLiveError(serverError);
  const [show, setShow] = useState(false);
  const [value, setValue] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const id = `f-${name}`;
  // React resets forms after a server action; keep the strength meter in sync
  useEffect(() => {
    const form = inputRef.current?.form;
    const onReset = () => setValue('');
    form?.addEventListener('reset', onReset);
    return () => form?.removeEventListener('reset', onReset);
  }, []);
  const score = Math.min(4, (value.length >= 10 ? 1 : 0) + (value.length >= 14 ? 1 : 0) + (/[A-Z]/.test(value) && /[a-z]/.test(value) ? 1 : 0) + (/[\d\W]/.test(value) ? 1 : 0));
  const colors = ['var(--line)', '#d9877f', '#e8b04f', '#a8c686', 'var(--green)'];
  return (
    <label className="field" htmlFor={id}>
      <span className={s.fieldRow}><span>{label}</span>{hint && <span className={s.fieldHint}>{hint}</span>}</span>
      <span className={s.pwWrap}>
        <input
          ref={inputRef}
          id={id}
          name={name}
          type={show ? 'text' : 'password'}
          autoComplete={autoComplete}
          autoFocus={autoFocus}
          required
          onChange={(e) => { setValue(e.target.value); clear(); }}
          aria-invalid={!!error}
          aria-describedby={error ? `${id}-err` : undefined}
          className={`input ${error ? s.inputError : ''}`}
        />
        <button type="button" className={s.pwToggle} onClick={() => setShow((v) => !v)} aria-label={show ? 'Hide password' : 'Show password'}>
          {show ? 'Hide' : 'Show'}
        </button>
      </span>
      {meter && (
        <span className={s.meter} aria-hidden="true">
          {[1, 2, 3, 4].map((i) => <i key={i} style={{ background: value && i <= score ? colors[score] : undefined }} />)}
        </span>
      )}
      {error && <span id={`${id}-err`} className={`fade-in ${s.fieldError}`}>{error}</span>}
    </label>
  );
}

const initial: FormState = {};

/* ---------------- auth forms ---------------- */

export function LoginForm({ next, notice, email }: { next?: string; notice?: { tone: 'ok' | 'info' | 'error'; text: string }; email?: string }) {
  const [state, action] = useActionState(logIn, initial);
  const [resendState, resend] = useActionState(resendVerification, initial);
  return (
    <>
      {notice && !state.message && <Notice tone={notice.tone}>{notice.text}</Notice>}
      {state.message && (
        <Notice tone="error">
          {state.message}{' '}
          {state.code === 'locked' && <Link href="/panel/forgot-password" className="link-inline">Reset password</Link>}
        </Notice>
      )}
      {state.code === 'unverified' && (
        resendState.ok ? <Notice tone="ok">{resendState.message}</Notice> : (
          <form action={resend}>
            <input type="hidden" name="email" value={state.values?.email ?? ''} />
            <button className={s.linkBtn} type="submit">Send the confirmation link again</button>
          </form>
        )
      )}
      <form action={action} className={s.form} noValidate>
        <input type="hidden" name="next" value={next ?? '/panel'} />
        <Field name="email" label="Email" type="email" autoComplete="email" defaultValue={state.values?.email ?? email} required autoFocus={!email} />
        <PasswordField name="password" label="Password" autoComplete="current-password" autoFocus={!!email} hint={<Link href="/panel/forgot-password" className="link-inline">Forgot password?</Link>} />
        <Submit pendingLabel="Signing in…">Sign in</Submit>
        <LegalNote action="signing in" />
      </form>
    </>
  );
}

/** "By signing in / creating an account, you agree to …": the usual pattern instead of a tick box. */
function LegalNote({ action }: { action: string }) {
  return (
    <p className={s.legalNote}>
      By {action}, you agree to our <Link href="/legal/terms" target="_blank" className="link-inline">Terms of Service</Link> and{' '}
      <Link href="/legal/privacy" target="_blank" className="link-inline">Privacy Policy</Link>.
    </p>
  );
}

export function SignupForm({ next }: { next?: string } = {}) {
  const [state, action] = useActionState(signUp, initial);
  const e = state.errors ?? {};
  return (
    <>
      {state.message && <Notice tone="error">{state.message}</Notice>}
      <form action={action} className={s.form} noValidate>
        {next && <input type="hidden" name="next" value={next} />}
        <Field name="name" label="Your name" autoComplete="name" defaultValue={state.values?.name} error={e.name} required autoFocus />
        <Field name="email" label="Work email" type="email" autoComplete="email" defaultValue={state.values?.email} error={e.email} required />
        <Field name="company" label="Company or project" hint="Optional" autoComplete="organization" defaultValue={state.values?.company} />
        {/* Bot trap: hidden from people and screen readers; only form-filling bots put something in it */}
        <div aria-hidden="true" style={{ position: 'absolute', left: '-10000px', width: 1, height: 1, overflow: 'hidden' }}>
          <label>Website<input type="text" name="website" tabIndex={-1} autoComplete="off" defaultValue="" /></label>
        </div>
        <PasswordField name="password" label="Password" autoComplete="new-password" hint="10+ characters" error={e.password} meter />
        <Submit pendingLabel="Creating account…">Create account</Submit>
        <LegalNote action="creating an account" />
      </form>
    </>
  );
}

export function ResendForm({ email }: { email: string }) {
  const [state, action] = useActionState(resendVerification, initial);
  if (state.ok) return <Notice tone="ok">{state.message}</Notice>;
  return (
    <form action={action}>
      <input type="hidden" name="email" value={email} />
      {state.message && <Notice tone="error">{state.message}</Notice>}
      <span style={{ fontSize: 14, color: 'var(--muted)' }}>Didn&apos;t get it? Check spam, or <button className={s.linkBtn} type="submit">send it again</button>.</span>
    </form>
  );
}

export function ForgotForm() {
  const [state, action] = useActionState(requestPasswordReset, initial);
  if (state.ok) return <Notice tone="ok">{state.message}</Notice>;
  return (
    <>
      {state.message && <Notice tone="error">{state.message}</Notice>}
      <form action={action} className={s.form} noValidate>
        <Field name="email" label="Email" type="email" autoComplete="email" defaultValue={state.values?.email} required autoFocus />
        <Submit pendingLabel="Sending…">Send reset link</Submit>
      </form>
    </>
  );
}

export function ResetForm({ token }: { token: string }) {
  const [state, action] = useActionState(resetPassword, initial);
  const e = state.errors ?? {};
  return (
    <>
      {state.message && <Notice tone="error">{state.message} <Link href="/panel/forgot-password" className="link-inline">Request a new link</Link></Notice>}
      <form action={action} className={s.form} noValidate>
        <input type="hidden" name="token" value={token} />
        <PasswordField name="password" label="New password" autoComplete="new-password" hint="10+ characters" error={e.password} meter autoFocus />
        <PasswordField name="confirm" label="Confirm new password" autoComplete="new-password" error={e.confirm} />
        <Submit pendingLabel="Saving…">Save password and sign in</Submit>
      </form>
    </>
  );
}

/* ---------------- settings forms ---------------- */

export function ProfileForm({ name, email }: { name: string; email: string }) {
  const [state, action] = useActionState(updateProfile, initial);
  return (
    <form action={action} className={s.form} noValidate>
      {state.ok && <Notice tone="ok">{state.message}</Notice>}
      <Field name="name" label="Name" autoComplete="name" defaultValue={state.values?.name ?? name} error={state.errors?.name} required />
      <Field name="email" label="Email" defaultValue={email} readOnly hint="Contact support to change" />
      <div className={s.formActions}><Submit block={false} pendingLabel="Saving…">Save profile</Submit></div>
    </form>
  );
}

export function PasswordForm() {
  const [state, action] = useActionState(changePassword, initial);
  const e = state.errors ?? {};
  return (
    <form action={action} className={s.form} noValidate key={state.ok ? 'done' : 'form'}>
      {state.ok && <Notice tone="ok">{state.message}</Notice>}
      <PasswordField name="current" label="Current password" autoComplete="current-password" error={e.current} />
      <PasswordField name="password" label="New password" autoComplete="new-password" hint="10+ characters" error={e.password} meter />
      <div className={s.formActions}><Submit block={false} pendingLabel="Updating…">Change password</Submit></div>
    </form>
  );
}

type OrgValues = { name: string; billingEmail: string; line1: string; line2: string; city: string; postalCode: string; country: string; taxId: string };

export function OrganisationForm({ values, canEdit }: { values: OrgValues; canEdit: boolean }) {
  const [state, action] = useActionState(updateOrganisation, initial);
  const v = { ...values, ...(state.values ?? {}) } as OrgValues;
  const e = state.errors ?? {};
  const ro = !canEdit;
  return (
    <form action={action} className={s.form} noValidate>
      {state.ok && <Notice tone="ok">{state.message}</Notice>}
      {state.message && !state.ok && <Notice tone="error">{state.message}</Notice>}
      {ro && <Notice tone="info">Only owners and billing members can change these details.</Notice>}
      <Field name="name" label="Organisation name" defaultValue={v.name} error={e.name} readOnly={ro} required />
      <Field name="billingEmail" label="Billing email" type="email" defaultValue={v.billingEmail} error={e.billingEmail} readOnly={ro} hint="Invoices are sent here" />
      <Field name="line1" label="Address" defaultValue={v.line1} readOnly={ro} autoComplete="address-line1" />
      <Field name="line2" label="Address line 2" defaultValue={v.line2} readOnly={ro} hint="Optional" autoComplete="address-line2" />
      <div className={s.two}>
        <Field name="city" label="City" defaultValue={v.city} readOnly={ro} autoComplete="address-level2" />
        <Field name="postalCode" label="Postcode" defaultValue={v.postalCode} readOnly={ro} autoComplete="postal-code" />
      </div>
      <div className={s.two}>
        <Field name="country" label="Country code" defaultValue={v.country} error={e.country} readOnly={ro} placeholder="GB" autoComplete="country" />
        <Field name="taxId" label="Tax / VAT ID" defaultValue={v.taxId} readOnly={ro} hint="Optional" />
      </div>
      {canEdit && <div className={s.formActions}><Submit block={false} pendingLabel="Saving…">Save details</Submit></div>}
    </form>
  );
}
