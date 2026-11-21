import Link from 'next/link';
import { ForgotForm } from '@/components/panel/forms';
import s from '@/components/panel/panel.module.css';

export const metadata = { title: 'Reset password' };

export default function ForgotPasswordPage() {
  return (
    <>
      <h1 className={s.authTitle}>Reset your password.</h1>
      <p className={s.authLead}>Enter your account email and we&apos;ll send you a link to choose a new password.</p>
      <ForgotForm />
      <p className={s.authFoot}><Link href="/panel/login" className="link-inline">Back to sign in</Link></p>
    </>
  );
}
