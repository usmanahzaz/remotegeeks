import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Icon } from '@/components/Icon';
import { isSafeNext } from '@/lib/panel/next';
import { getResume } from '@/lib/panel/session';
import s from '@/components/panel/panel.module.css';

export const metadata = { title: 'Confirm email' };

/** Confirmation links land here; the work happens in /api/panel/verify (it may sign the customer in, which a page can't). */
export default async function VerifyPage({ searchParams }: { searchParams: Promise<{ token?: string; next?: string; expired?: string }> }) {
  const { token, next, expired } = await searchParams;
  if (token && !expired) {
    const qs = new URLSearchParams({ token, ...(next ? { next } : {}) });
    redirect(`/api/panel/verify?${qs}`);
  }
  const go = isSafeNext(next) ? next : (await getResume()).next;
  return (
    <>
      <span className={s.emptyIcon}><Icon name="shield" size={20} stroke="var(--accent)" /></span>
      <h1 className={s.authTitle}>This link has expired.</h1>
      <p className={s.authLead}>Confirmation links can only be used once. If you&apos;ve already confirmed, just sign in{go ? ' and we’ll take you back to where you were' : ''}. Otherwise sign in and we&apos;ll offer to send a fresh link.</p>
      <Link href={go ? `/panel/login?next=${encodeURIComponent(go)}` : '/panel/login'} className="btn btn--dark btn--block">Go to sign in</Link>
    </>
  );
}
