import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Icon } from '@/components/Icon';
import { verifyEmail } from '@/lib/panel/actions';
import { getResume } from '@/lib/panel/session';
import s from '@/components/panel/panel.module.css';

export const metadata = { title: 'Confirm email' };

export default async function VerifyPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token = '' } = await searchParams;
  const ok = await verifyEmail(token);
  if (ok) {
    // Opened in the browser they signed up in? Carry on to the order they started.
    const { next, email } = await getResume();
    const qs = new URLSearchParams({ verified: '1', ...(next ? { next } : {}), ...(email ? { email } : {}) });
    redirect(`/panel/login?${qs}`);
  }
  return (
    <>
      <span className={s.emptyIcon}><Icon name="shield" size={20} stroke="var(--accent)" /></span>
      <h1 className={s.authTitle}>This link has expired.</h1>
      <p className={s.authLead}>Confirmation links can only be used once. Sign in and we&apos;ll offer to send a fresh one — or, if you&apos;ve already confirmed, just sign in.</p>
      <Link href="/panel/login" className="btn btn--dark btn--block">Go to sign in</Link>
    </>
  );
}
