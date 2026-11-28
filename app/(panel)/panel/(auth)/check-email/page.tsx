import Link from 'next/link';
import { Icon } from '@/components/Icon';
import { ResendForm } from '@/components/panel/forms';
import s from '@/components/panel/panel.module.css';

export const metadata = { title: 'Check your email' };

export default async function CheckEmailPage({ searchParams }: { searchParams: Promise<{ email?: string; next?: string }> }) {
  const { email = '', next } = await searchParams;
  const safe = next?.startsWith('/panel') && !next.startsWith('//') ? next : undefined;
  return (
    <>
      <span className={s.emptyIcon}><Icon name="mail" size={20} stroke="var(--accent)" /></span>
      <h1 className={s.authTitle}>Check your email.</h1>
      <p className={s.authLead}>
        We sent a confirmation link to {email ? <strong style={{ color: 'var(--ink)' }}>{email}</strong> : 'your inbox'}.
        {safe ? ' Open it and you’ll go straight back to your order — everything you picked is saved.' : ' Open it to finish setting up your account.'}
      </p>
      {email && <ResendForm email={email} />}
      <p className={s.authFoot}>Already confirmed? <Link href={safe ? `/panel/login?next=${encodeURIComponent(safe)}` : '/panel/login'} className="link-inline">Sign in</Link></p>
    </>
  );
}
