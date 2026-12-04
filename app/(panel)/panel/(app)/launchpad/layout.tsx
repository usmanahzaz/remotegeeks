import type { ReactNode } from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { NavTabs } from '@/components/launchpad/NavTabs';
import { launchpadVisible } from '@/lib/launchpad/visibility';
import { requirePanel } from '@/lib/panel/session';
import { launchpadService } from '@/lib/launchpad/entitlements';
import s from '@/components/launchpad/portal.module.css';

const day = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });

/** Billing state everyone in the account should see (BILLING_SYNC.md). */
async function BillingBanner() {
  const { organisation } = await requirePanel();
  const svc = await launchpadService(organisation.id);
  if (!svc) return null;
  const lb = svc.launchpadBilling ?? {};
  let tone: 'warn' | 'bad' | 'info' | null = null;
  let text = '';
  if (svc.status === 'cancelled' || (svc.status === 'suspended' && lb.deleteAfter)) {
    tone = 'bad';
    text = `Your Launchpad plan has ended and your apps are paused.${lb.deleteAfter ? ` Your data is kept until ${day(lb.deleteAfter)}.` : ''} Pick a plan to switch them back on.`;
  } else if (lb.suspendedAt) {
    tone = 'bad';
    text = 'Your apps and databases are paused because payment didn’t go through. Nothing has been deleted; they restart automatically once payment succeeds.';
  } else if (svc.status === 'past_due') {
    tone = 'warn';
    text = `We couldn’t take payment for Launchpad. Your apps keep running${lb.graceEndsAt ? ` until ${day(lb.graceEndsAt)}` : ''}; please update your card to avoid a pause.`;
  } else if (svc.cancelAtPeriodEnd && svc.currentPeriodEnd) {
    tone = 'info';
    text = `Your Launchpad plan ends on ${day(svc.currentPeriodEnd)}. Your apps keep running until then.`;
  }
  if (!tone) return null;
  return (
    <div className={`${s.billingBanner} ${s[`bb_${tone}`]}`} role={tone === 'info' ? 'status' : 'alert'}>
      <span>{text}</span>
      <Link href={tone === 'info' ? '/panel/launchpad/plans' : svc.status === 'cancelled' ? '/panel/launchpad/plans' : '/panel/billing'} className="btn btn--light btn--sm">{tone === 'info' ? 'Keep my plan' : svc.status === 'cancelled' ? 'Pick a plan' : 'Update payment'}</Link>
    </div>
  );
}

export default async function LaunchpadLayout({ children }: { children: ReactNode }) {
  if (!(await launchpadVisible())) notFound();
  return (
    <>
      <NavTabs
        variant="subnav"
        label="Launchpad"
        tabs={[
          { href: '/panel/launchpad', label: 'Projects' },
          { href: '/panel/launchpad/new', label: 'New deployment' },
          { href: '/panel/launchpad/assistant', label: 'Assistant' },
          { href: '/panel/launchpad/ai-tools', label: 'AI tools' },
          { href: '/panel/launchpad/usage', label: 'Usage' },
          { href: '/panel/launchpad/plans', label: 'Plans' },
        ]}
      />
      <BillingBanner />
      {children}
    </>
  );
}
