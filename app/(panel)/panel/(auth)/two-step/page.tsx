import Link from 'next/link';
import { redirect } from 'next/navigation';
import { isSafeNext } from '@/lib/panel/next';
import { getCustomer, getPayloadClient, twoFactorPendingCustomer } from '@/lib/panel/session';
import { loadTwoFactor } from '@/lib/auth/two-factor-server';
import { maskEmail } from '@/lib/auth/two-factor';
import { SignInCodeForm } from '@/components/panel/TwoFactor';
import { PasskeySignIn } from '@/components/panel/Passkeys';
import { listPasskeys } from '@/lib/auth/passkeys';
import t from '@/components/panel/two-factor.module.css';
import s from '@/components/panel/panel.module.css';

export const metadata = { title: 'Two-step sign-in', robots: { index: false } };

type Props = { searchParams: Promise<Record<string, string | undefined>> };

/** Second step of signing in, after the right password (see lib/panel/two-factor-actions.ts). */
export default async function TwoStepPage({ searchParams }: Props) {
  const sp = await searchParams;
  const next = isSafeNext(sp.next) ? sp.next : undefined;
  if (await getCustomer()) redirect(next ?? '/panel');
  const id = await twoFactorPendingCustomer();
  const payload = await getPayloadClient();
  const acct = id ? await loadTwoFactor(payload, id) : null;
  if (!acct || acct.method === 'off') redirect(next ? `/panel/login?two-step-expired=1&next=${encodeURIComponent(next)}` : '/panel/login?two-step-expired=1');
  const hasPasskey = (await listPasskeys(payload, acct.id)).length > 0;
  return (
    <>
      <h1 className={s.authTitle}>Two-step sign-in</h1>
      <SignInCodeForm method={acct.method as 'app' | 'email'} email={maskEmail(acct.email)} next={next} />
      {hasPasskey && (<><div className={t.or}>or</div><PasskeySignIn next={next} secondStep label="Use a passkey" /></>)}
      <p className={s.authFoot}>
        Lost your phone and your recovery codes? <Link href="/contact" className="link-inline">Contact support</Link>.<br />
        <Link href="/panel/login" className="link-inline">Sign in with a different account</Link>
      </p>
    </>
  );
}
