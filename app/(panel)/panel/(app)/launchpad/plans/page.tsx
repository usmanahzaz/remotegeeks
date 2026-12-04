import { redirect } from 'next/navigation';
import { Icon } from '@/components/Icon';
import { PageHead } from '@/components/panel/ui';
import { launchpadSalesOpen } from '@/lib/launchpad/visibility';
import { PlanPicker, type PlanCard } from '@/components/launchpad/PlanPicker';
import { getPayloadClient, requirePanel } from '@/lib/panel/session';
import { isStripeConfigured } from '@/lib/billing/stripe';
import { fulfilCheckoutSession } from '@/lib/billing/fulfil';
import { applyNewCard } from '@/lib/billing/new-card';
import { getEntitlements, launchpadService, overLimits } from '@/lib/launchpad/entitlements';
import p from '@/components/panel/panel.module.css';

export const metadata = { title: 'Plans · Launchpad' };

const mb = (n: number) => (n >= 1024 ? `${n / 1024} GB` : `${n} MB`);

export default async function LaunchpadPlans({ searchParams }: { searchParams: Promise<{ session_id?: string; cancelled?: string; plan?: string; interval?: string; need?: string; card_session?: string; card_cancelled?: string; retry?: string; ri?: string }> }) {
  const { session_id, cancelled, plan: picked, interval: pickedInterval, need, card_session, card_cancelled, retry, ri } = await searchParams;
  const { organisation, role } = await requirePanel();
  const payload = await getPayloadClient();
  let welcome = false;
  if (session_id && isStripeConfigured()) {
    // Back from Stripe Checkout: confirm now rather than waiting for the webhook
    const svc = await fulfilCheckoutSession(payload, session_id).catch((err) => { console.error('[launchpad] checkout fulfil failed', err); return null; });
    const orgId = svc ? (typeof svc.organisation === 'object' ? svc.organisation.id : svc.organisation) : null;
    welcome = !!svc && orgId === organisation.id;
    // Paid: straight to the board to deploy the first app
    if (welcome) redirect('/panel/launchpad?welcome=1');
  }
  // Back from adding a card after a declined upgrade: make it the default, then offer the upgrade again
  const newCard = card_session && isStripeConfigured() && (role === 'owner' || role === 'billing')
    ? await applyNewCard(card_session, organisation.id).catch((err) => { console.error('[launchpad] saving the new card failed', err); return null; })
    : null;
  const [{ docs }, service, ent] = await Promise.all([
    payload.find({ collection: 'plans', where: { and: [{ product: { equals: 'launchpad' } }, { active: { equals: true } }] }, sort: 'sortOrder', limit: 20, depth: 0, overrideAccess: true }),
    launchpadService(organisation.id),
    getEntitlements(organisation.id),
  ]);
  const over = await overLimits(organisation.id, ent);
  const cards: PlanCard[] = docs.map((d) => {
    const l = d.launchpad ?? {};
    const overage = l.allowOverage ? [l.overageBandwidthPerGb ? `$${l.overageBandwidthPerGb}/GB` : '', l.overageBuildMinute ? `$${l.overageBuildMinute}/build min` : '', l.overageAiRequest ? `$${l.overageAiRequest}/assistant request` : ''].filter(Boolean).join(' · ') : '';
    return {
      slug: d.slug, name: d.name, blurb: d.blurb, monthly: d.monthlyPrice, yearly: d.yearlyPrice ?? null, featured: !!d.featured,
      lines: [
        `${l.maxApps ?? 1} app${(l.maxApps ?? 1) === 1 ? '' : 's'} · ${l.cpus ?? 0.5} vCPU · ${mb(l.memoryMb ?? 512)} each`,
        `${l.bandwidthGb ?? 0} GB bandwidth · ${l.buildMinutes ?? 0} build minutes a month`,
        `${l.maxDatabases ?? 0} database${(l.maxDatabases ?? 0) === 1 ? '' : 's'}`,
        l.customDomains ? 'Custom domains with free HTTPS' : 'Launchpad address only',
        ...(l.previewDeploys ? ['Preview deployments'] : []),
        `${l.aiRequestsPerMonth ?? 0} assistant requests a month`,
        ...(l.sleepWhenIdle ? ['Apps sleep when idle'] : []),
      ],
      overage: overage ? `Above the allowance (monthly billing): ${overage}` : null,
    };
  });
  const current = service && typeof service.plan === 'object' && service.plan && service.status !== 'pending_payment'
    ? { slug: service.plan.slug, interval: (service.interval ?? 'month') as 'month' | 'year', perMonth: service.interval === 'year' && service.plan.yearlyPrice ? service.plan.yearlyPrice / 12 : service.plan.monthlyPrice }
    : null;
  const pendingId = service?.launchpadBilling?.pendingPlan;
  const pendingSlug = pendingId ? docs.find((d) => d.id === (typeof pendingId === 'object' ? pendingId.id : pendingId))?.slug ?? null : null;

  return (
    <>
      <PageHead title="Plans" lead={!launchpadSalesOpen() && !current ? 'Launchpad plans open soon. Here’s what each one includes.' : current ? `You’re on ${ent.plan}. Upgrades apply straight away; downgrades at the end of your billing period.` : ent.source === 'trial' ? 'You’re on the free trial allowance. Pick a plan for more apps, resources and custom domains.' : 'Pick a plan to start deploying.'} />
      {welcome && <div className={`${p.notice} ${p.noticeOk}`} role="status"><Icon name="check" size={16} />Thanks, your Launchpad plan is active. Your new allowance applies to all your apps now.</div>}
      {card_session && !newCard && <div className={`${p.notice} ${p.noticeError}`} role="alert"><Icon name="close" size={16} />We couldn’t save that card. Please try again, or add it in Billing & Payments.</div>}
      {card_cancelled && <div className={`${p.notice} ${p.noticeInfo}`}>No card was added. Your plan hasn’t changed.</div>}
      {cancelled && <div className={`${p.notice} ${p.noticeInfo}`}>Checkout was cancelled. Nothing was charged.</div>}
      {need && !current && <div className={`${p.notice} ${p.noticeInfo}`}><Icon name="rocket" size={16} />Choose a plan first. As soon as it’s paid you can connect GitHub and deploy.</div>}
      {over.toRemove.length > 0 && <div className={`${p.notice} ${p.noticeError}`} role="alert"><Icon name="close" size={16} />You’re using more than your plan includes: remove {over.toRemove.join(', ')}, or upgrade. Nothing has been deleted; you just can’t add more until you’re within the plan.</div>}
      {cards.length === 0 ? <div className={`${p.notice} ${p.noticeInfo}`}>Launchpad plans are being finalised. You can keep using the trial allowance until then.</div> : (
        <PlanPicker
          plans={cards}
          current={current}
          canPay={role === 'owner' || role === 'billing'}
          billingOn={isStripeConfigured() && launchpadSalesOpen()}
          comingSoon={!launchpadSalesOpen()}
          cancelAt={service?.cancelAtPeriodEnd && service.currentPeriodEnd ? new Date(service.currentPeriodEnd).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : null}
          pendingPlan={pendingSlug}
          newCard={newCard ? `${newCard.brand.charAt(0).toUpperCase()}${newCard.brand.slice(1)} ending ${newCard.last4}` : null}
          retry={newCard && current && retry && docs.some((d) => d.slug === retry) ? { slug: retry, interval: ri === 'year' ? 'year' : 'month' } : null}
          picked={!current && picked && docs.some((d) => d.slug === picked) ? { slug: picked, interval: pickedInterval === 'year' ? 'year' : 'month' } : null}
        />
      )}
      {role !== 'owner' && role !== 'billing' && <p className="muted" style={{ fontSize: 13 }}>Only account owners and billing members can change the plan.</p>}
    </>
  );
}
