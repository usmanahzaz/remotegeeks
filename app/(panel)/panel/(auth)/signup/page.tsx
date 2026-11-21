import Link from 'next/link';
import { redirect } from 'next/navigation';
import { SignupForm } from '@/components/panel/forms';
import { getCustomer } from '@/lib/panel/session';
import s from '@/components/panel/panel.module.css';

export const metadata = { title: 'Create account' };

export default async function SignupPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  if (await getCustomer()) redirect(next?.startsWith('/panel') ? next : '/panel');
  return (
    <>
      <h1 className={s.authTitle}>Create your account.</h1>
      <p className={s.authLead}>{next?.startsWith('/panel/checkout') ? 'Create an account to finish your order — it takes a minute.' : 'One account for websites, apps and everything in between.'}</p>
      <SignupForm />
      <p className={s.authFoot}>Already have an account? <Link href={next ? `/panel/login?next=${encodeURIComponent(next)}` : '/panel/login'} className="link-inline">Sign in</Link></p>
    </>
  );
}
