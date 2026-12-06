import { layout } from '../../cms/emails';
import type { CodePurpose } from './two-factor';

/** Emails for two-step sign-in. Codes appear only in the body, never in the subject (lock-screen previews). */
const base = () => process.env.NEXT_PUBLIC_SERVER_URL || 'http://localhost:3000';
const security = () => `${base()}/panel/settings#security`;
const big = (code: string) => `<p style="font-size:32px;font-weight:700;letter-spacing:6px;margin:20px 0;font-family:ui-monospace,Menlo,monospace">${code}</p>`;

const intro: Record<CodePurpose, string> = {
  signin: 'Use this code to finish signing in to RemoteGeeks.',
  setup: 'Use this code to turn on two-step sign-in with email codes.',
  manage: 'Use this code to confirm a change to your two-step sign-in settings.',
};

export const twoFactorCodeEmail = (code: string, purpose: CodePurpose) => ({
  subject: purpose === 'signin' ? 'Your RemoteGeeks sign-in code' : 'Your RemoteGeeks security code',
  html: layout('Your code', `<p>${intro[purpose]}</p>${big(code)}<p>It works for 10 minutes, once. Never share it: RemoteGeeks staff will never ask for it.</p><p>If you didn’t try to sign in, someone may know your password. Change it in Account Settings.</p>`),
});

export const twoFactorOnEmail = (method: 'app' | 'email') => ({
  subject: 'Two-step sign-in is on',
  html: layout('Two-step sign-in is on', `<p>From now on, signing in to RemoteGeeks needs your password and ${method === 'app' ? 'a code from your authenticator app' : 'a code we email you'}.</p><p>Keep your recovery codes somewhere safe. If this wasn’t you, contact support straight away.</p>`, { label: 'View security settings', href: security() }),
});

export const twoFactorOffEmail = () => ({
  subject: 'Two-step sign-in is off',
  html: layout('Two-step sign-in is off', '<p>Two-step sign-in was turned off for your RemoteGeeks account. Signing in now needs only your password.</p><p>If this wasn’t you, change your password and contact support straight away.</p>', { label: 'Turn it back on', href: security() }),
});

export const recoveryUsedEmail = (left: number) => ({
  subject: 'A recovery code was used',
  html: layout('A recovery code was used', `<p>Someone signed in to your RemoteGeeks account with one of your recovery codes. You have ${left} left.</p><p>${left <= 3 ? 'You’re running low. Create new codes in Account Settings. ' : ''}If this wasn’t you, change your password and contact support straight away.</p>`, { label: 'View security settings', href: security() }),
});

export const passkeyAddedEmail = (name: string) => ({
  subject: 'A passkey was added to your account',
  html: layout('New passkey added', `<p>A passkey (“${name.replace(/[&<>"']/g, '')}”) was added to your RemoteGeeks account. It can be used to sign in without your password.</p><p>If this wasn’t you, remove it in Account Settings, change your password and contact support straight away.</p>`, { label: 'View security settings', href: `${base()}/panel/settings#passkeys` }),
});
