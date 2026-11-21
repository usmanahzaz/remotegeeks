import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Icon } from '@/components/Icon';
import { verifyEmail } from '@/lib/panel/actions';
import s from '@/components/panel/panel.module.css';

export const metadata = { title: 'Confirm email' };

export default async function VerifyPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token = '' } = await searchParams;
  const ok = await verifyEmail(token);
  if (ok) redirect('/panel/login?verified=1');
  return (
    <>
      <span className={s.emptyIcon}><Icon name="shield" size={20} stroke="var(--accent)" /></span>
      <h1 className={s.authTitle}>This link has expired.</h1>
      <p className={s.authLead}>Confirmation links can only be used once. Sign in and we&apos;ll offer to send a fresh one — or, if you&apos;ve already confirmed, just sign in.</p>
      <Link href="/panel/login" className="btn btn--dark btn--block">Go to sign in</Link>
    </>
  );
}
