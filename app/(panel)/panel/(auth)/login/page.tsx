import Link from 'next/link';
import { redirect } from 'next/navigation';
import { isSafeNext } from '@/lib/panel/next';
import { LoginForm, Notice } from '@/components/panel/forms';
import { getCustomer, getResume } from '@/lib/panel/session';
import { PasskeySignIn } from '@/components/panel/Passkeys';
import { SocialButtons } from '@/components/panel/SocialButtons';
import { enabledProviders, socialMessage } from '@/lib/auth/social';
import s from '@/components/panel/panel.module.css';
import t from '@/components/panel/two-factor.module.css';

export const metadata = { title: 'Sign in' };

type Props = { searchParams: Promise<Record<string, string | undefined>> };

export default async function LoginPage({ searchParams }: Props) {
  const sp = await searchParams;
  const resume = await getResume();
  const next = isSafeNext(sp.next) ? sp.next : resume.next;
  if (await getCustomer()) redirect(next ?? '/panel');
  const providers = enabledProviders();
  const socialError = socialMessage(sp['social-error'], sp.provider);
  const notice =
    socialError ? { tone: 'error' as const, text: socialError }
    : sp['signed-out'] ? { tone: 'info' as const, text: 'You’ve been signed out.' }
    : sp.verified ? { tone: 'ok' as const, text: next ? 'Email confirmed. Sign in and we’ll take you back to your order.' : 'Email confirmed. Sign in to continue.' }
    : sp.error === 'no-organisation' ? { tone: 'error' as const, text: 'Your account isn’t linked to an organisation. Please contact support.' }
    : sp['password-reset'] ? { tone: 'ok' as const, text: 'Password saved. Sign in with your new password and your two-step code.' }
    : sp['two-step-expired'] ? { tone: 'info' as const, text: 'Your sign-in timed out. Please sign in again.' }
    : undefined;
  return (
    <>
      <h1 className={s.authTitle}>Welcome back.</h1>
      <p className={s.authLead}>Sign in to manage your hosting, apps and billing.</p>
      {providers.length > 0 ? (
        <>
          {/* One click first (Google / GitHub / LinkedIn, or a passkey), then email and password */}
          {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
          <SocialButtons providers={providers} from="login" next={next} />
          <PasskeySignIn next={next} />
          <p className={s.legalNote} style={{ margin: 0 }}>
            New here? Continuing creates your account, and you agree to our <Link href="/legal/terms" target="_blank" className="link-inline">Terms of Service</Link> and{' '}
            <Link href="/legal/privacy" target="_blank" className="link-inline">Privacy Policy</Link>.
          </p>
          <div className={t.or}>or use your email</div>
          <LoginForm next={next} email={sp.email?.slice(0, 200) ?? resume.email} />
        </>
      ) : (
        <>
          <LoginForm next={next} notice={notice} email={sp.email?.slice(0, 200) ?? resume.email} />
          <div className={t.or}>or</div>
          <PasskeySignIn next={next} />
        </>
      )}
      <p className={s.authFoot}>New to RemoteGeeks? <Link href={next ? `/panel/signup?next=${encodeURIComponent(next)}` : '/panel/signup'} className="link-inline">Create an account</Link></p>
    </>
  );
}
