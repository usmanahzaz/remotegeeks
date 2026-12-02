import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Icon } from '@/components/Icon';
import { SignupForm } from '@/components/panel/forms';
import { getCustomer } from '@/lib/panel/session';
import { getEmailPlanPrices } from '@/lib/pricing/catalog';
import { plansFor } from '@/lib/billing/catalog';
import { formatUsd } from '@/lib/pricing/rules';
import s from '@/components/panel/panel.module.css';

export const metadata = { title: 'Create account' };

/** What the visitor was buying when they were sent here, shown so they know it's saved. */
async function pickedItem(next?: string): Promise<{ title: string; detail: string } | null> {
  if (!next?.startsWith('/panel/')) return null;
  const url = new URL(next, 'https://x.invalid');
  if (url.pathname === '/panel/email/new') {
    const slug = url.searchParams.get('plan');
    const plan = (await getEmailPlanPrices()).find((p) => p.slug === slug);
    if (!plan) return { title: 'Premium Email', detail: 'Pick your plan after signing up' };
    const yearly = url.searchParams.get('interval') === 'year' && plan.yearly != null;
    return { title: `Premium Email — ${plan.name}`, detail: yearly ? `${formatUsd(plan.yearly!)} per mailbox / year` : `${formatUsd(plan.monthly)} per mailbox / month` };
  }
  if (url.pathname === '/panel/launchpad/plans') {
    const plan = (await plansFor('launchpad')).find((p) => p.slug === url.searchParams.get('plan'));
    if (!plan) return { title: 'Launchpad', detail: 'Pick your plan after signing up' };
    const yearly = url.searchParams.get('interval') === 'year' && plan.yearlyPrice;
    return { title: `Launchpad — ${plan.name}`, detail: yearly ? `${formatUsd(plan.yearlyPrice!)} / year` : `${formatUsd(plan.monthlyPrice)} / month` };
  }
  if (url.pathname === '/panel/domains' && url.searchParams.get('q')) return { title: 'Domain search', detail: url.searchParams.get('q')!.slice(0, 80) };
  if (url.pathname.startsWith('/panel/checkout')) return { title: 'Your order', detail: 'Ready to finish' };
  return null;
}

export default async function SignupPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const safe = next?.startsWith('/panel') && !next.startsWith('//') ? next : undefined;
  if (await getCustomer()) redirect(safe ?? '/panel');
  const picked = await pickedItem(safe);
  return (
    <>
      <h1 className={s.authTitle}>{picked ? 'Almost there.' : 'Create your account.'}</h1>
      <p className={s.authLead}>{picked ? 'Create your account and we’ll take you straight back to your order — nothing to pick again.' : 'One account for websites, apps and everything in between.'}</p>
      {picked && (
        <div className={s.picked}>
          <Icon name="check" size={16} strokeWidth={2.6} stroke="var(--green)" />
          <span><b>{picked.title}</b><small>{picked.detail}</small></span>
          <span className={s.pickedTag}>Saved</span>
        </div>
      )}
      <SignupForm next={safe} />
      <p className={s.authFoot}>Already have an account? <Link href={safe ? `/panel/login?next=${encodeURIComponent(safe)}` : '/panel/login'} className="link-inline">Sign in</Link></p>
    </>
  );
}
