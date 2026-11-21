import Link from 'next/link';
import { ResetForm } from '@/components/panel/forms';
import s from '@/components/panel/panel.module.css';

export const metadata = { title: 'Choose a new password' };

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token = '' } = await searchParams;
  return (
    <>
      <h1 className={s.authTitle}>Choose a new password.</h1>
      {token ? <ResetForm token={token} /> : (
        <p className={s.authLead}>This page needs the link from your reset email. <Link href="/panel/forgot-password" className="link-inline">Request one</Link>.</p>
      )}
    </>
  );
}
