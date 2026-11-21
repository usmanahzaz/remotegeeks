import Link from 'next/link';
import { Icon } from '@/components/Icon';
import { ResendForm } from '@/components/panel/forms';
import s from '@/components/panel/panel.module.css';

export const metadata = { title: 'Check your email' };

export default async function CheckEmailPage({ searchParams }: { searchParams: Promise<{ email?: string }> }) {
  const { email = '' } = await searchParams;
  return (
    <>
      <span className={s.emptyIcon}><Icon name="mail" size={20} stroke="var(--accent)" /></span>
      <h1 className={s.authTitle}>Check your email.</h1>
      <p className={s.authLead}>
        We sent a confirmation link to {email ? <strong style={{ color: 'var(--ink)' }}>{email}</strong> : 'your inbox'}. Open it to finish setting up your account.
      </p>
      {email && <ResendForm email={email} />}
      <p className={s.authFoot}><Link href="/panel/login" className="link-inline">Back to sign in</Link></p>
    </>
  );
}
