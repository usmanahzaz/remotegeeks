import Link from 'next/link';
import { redirect } from 'next/navigation';
import { LoginForm } from '@/components/panel/forms';
import { getCustomer } from '@/lib/panel/session';
import s from '@/components/panel/panel.module.css';

export const metadata = { title: 'Sign in' };

type Props = { searchParams: Promise<Record<string, string | undefined>> };

export default async function LoginPage({ searchParams }: Props) {
  const sp = await searchParams;
  if (await getCustomer()) redirect(sp.next?.startsWith('/panel') ? sp.next : '/panel');
  const notice =
    sp['signed-out'] ? { tone: 'info' as const, text: 'You’ve been signed out.' }
    : sp.verified ? { tone: 'ok' as const, text: 'Email confirmed. Sign in to continue.' }
    : sp.error === 'no-organisation' ? { tone: 'error' as const, text: 'Your account isn’t linked to an organisation. Please contact support.' }
    : undefined;
  return (
    <>
      <h1 className={s.authTitle}>Welcome back.</h1>
      <p className={s.authLead}>Sign in to manage your hosting, apps and billing.</p>
      <LoginForm next={sp.next} notice={notice} />
      <p className={s.authFoot}>New to RemoteGeeks? <Link href={sp.next ? `/panel/signup?next=${encodeURIComponent(sp.next)}` : '/panel/signup'} className="link-inline">Create an account</Link></p>
    </>
  );
}
