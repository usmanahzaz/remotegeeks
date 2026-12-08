import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Icon } from '@/components/Icon';
import { Notice, SignupForm } from '@/components/panel/forms';
import { SocialButtons } from '@/components/panel/SocialButtons';
import { enabledProviders, socialMessage } from '@/lib/auth/social';
import { getCustomer } from '@/lib/panel/session';
import { getEmailPlanPrices } from '@/lib/pricing/catalog';
import { plansFor } from '@/lib/billing/catalog';
import { formatUsd } from '@/lib/pricing/rules';
import s from '@/components/panel/panel.module.css';
import t from '@/components/panel/two-factor.module.css';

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

export default async function SignupPage({ searchParams }: { searchParams: Promise<{ next?: string; 'social-error'?: string; provider?: string }> }) {
  const sp = await searchParams;
  const { next } = sp;
  const safe = next?.startsWith('/panel') && !next.startsWith('//') ? next : undefined;
  if (await getCustomer()) redirect(safe ?? '/panel');
  const picked = await pickedItem(safe);
  const providers = enabledProviders();
  const socialError = socialMessage(sp['social-error'], sp.provider);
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
      {socialError && <Notice tone="error">{socialError}</Notice>}
      {providers.length > 0 && (
        <>
          {/* One tap: the account is created and confirmed straight away (the provider has verified the email) */}
          <SocialButtons providers={providers} from="signup" next={safe} />
          <p className={s.legalNote} style={{ margin: 0 }}>
            By continuing, you agree to our <Link href="/legal/terms" target="_blank" className="link-inline">Terms of Service</Link> and{' '}
            <Link href="/legal/privacy" target="_blank" className="link-inline">Privacy Policy</Link>.
          </p>
          <div className={t.or}>or sign up with your email</div>
        </>
      )}
      <SignupForm next={safe} />
      <p className={s.authFoot}>Already have an account? <Link href={safe ? `/panel/login?next=${encodeURIComponent(safe)}` : '/panel/login'} className="link-inline">Sign in</Link></p>
    </>
  );
}
