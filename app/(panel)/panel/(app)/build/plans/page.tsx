import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { PageHead } from '@/components/panel/ui';
import { BuildPlans, type BuildPlanCard } from '@/components/build/BuildPlans';
import { getPayloadClient, requirePanel } from '@/lib/panel/session';
import { getStripe, isStripeConfigured } from '@/lib/billing/stripe';
import { fulfilCheckoutSession } from '@/lib/billing/fulfil';
import { buildOpen } from '@/lib/build/flags';
import { buildEntitlements, fulfilTopUp } from '@/lib/build/plans';
import { topUpFor, topUpPrice } from '@/lib/build/topups';
import { BuildTopUp } from '@/components/build/BuildTopUp';
import { creditPools } from '@/lib/build/credits';
import ps from '@/components/build/plans.module.css';
import { PAUSED_PLANS, withoutPaused } from '@/lib/build/plan-seeds';

export const metadata = { title: 'Plans · Geekie' };

export default async function BuildPlansPage({ searchParams }: { searchParams: Promise<{ session_id?: string; topup_session?: string; topped?: string; cancelled?: string; project?: string; next?: string; plan?: string }> }) {
  if (!buildOpen()) notFound();
  const { session_id, topup_session, topped, cancelled, project, next, plan } = await searchParams;
  const toBuild = next === 'build';
  const { organisation, role } = await requirePanel();
  const payload = await getPayloadClient();
  const projectId = Number.isInteger(Number(project)) && Number(project) > 0 ? Number(project) : null;

  if (session_id && isStripeConfigured()) {
    // Back from Stripe Checkout: confirm now rather than waiting for the webhook, then back to building
    const svc = await fulfilCheckoutSession(payload, session_id).catch((err) => { console.error('[build] checkout fulfil failed', err); return null; });
    const orgId = svc ? (typeof svc.organisation === 'object' ? svc.organisation.id : svc.organisation) : null;
    if (svc && orgId === organisation.id) redirect(toBuild ? '/build' : projectId ? `/panel/build/${projectId}` : '/panel/build?welcome=1');
  }

  if (topup_session && isStripeConfigured()) {
    // Back from a top-up: add the messages now (the webhook does it too; only once either way)
    const session = await getStripe().checkout.sessions.retrieve(topup_session).catch(() => null);
    const orgId = session ? await fulfilTopUp(payload, session).catch((err) => { console.error('[build] top-up fulfil failed', err); return null; }) : null;
    if (orgId === organisation.id) redirect(projectId ? `/panel/build/${projectId}?topped=1` : '/panel/build/plans?topped=1');
  }

  const [{ docs }, ent, pools] = await Promise.all([
    payload.find({ collection: 'plans', where: { and: [{ product: { equals: 'build' } }, { active: { equals: true } }] }, sort: 'sortOrder', limit: 20, depth: 0, overrideAccess: true }),
    buildEntitlements(payload, organisation.id),
    creditPools(payload, organisation.id),
  ]);
  const credits = pools.plan + pools.topup;
  const topUp = ent.plan && ent.state === 'active' ? topUpFor(ent.plan.slug) : null;
  const offered = docs.filter((d) => !PAUSED_PLANS.includes(d.slug) || ent.plan?.slug === d.slug);
  const plans: BuildPlanCard[] = offered.map((d) => ({ slug: d.slug, name: d.name, price: d.monthlyPrice, blurb: d.blurb, features: withoutPaused((d.features ?? []).map((f) => f.text)), cta: d.cta, featured: !!d.featured }));
  // The featured plan may be paused: Starter takes its place
  if (!plans.some((p) => p.featured)) plans.forEach((p) => { p.featured = p.slug === 'build-starter'; });
  const current = ent.plan ? { slug: ent.plan.slug, price: ent.plan.monthlyPrice } : null;
  // Picked on the website's pricing: that card is marked and brought into view, one click from checkout
  const picked = plans.find((p) => p.slug === plan && p.slug !== current?.slug) ?? null;

  return (
    <>
      <PageHead
        title="Geekie plans"
        lead="Every message builds or changes something. You never pay more than your plan."
        action={<Link href={toBuild ? '/build' : projectId ? `/panel/build/${projectId}` : '/panel/build'} className="btn btn--light btn--sm">Back to {toBuild ? 'your idea' : projectId ? 'your project' : 'projects'}</Link>}
      />
      <div className={ps.wrap}>
        <p className={ps.status}>
          <span>Plan: <b>{ent.plan ? ent.plan.name : 'none yet'}</b>{ent.state === 'grace' ? ' (payment overdue)' : ''}</span>
          <span>Messages left: <b>{credits}</b>{pools.topup > 0 ? ` (${pools.topup} from top-ups)` : ''}</span>
          {ent.plan && <span>Live sites: <b>{ent.liveSites === Infinity ? 'unlimited' : ent.liveSites}</b></span>}
        </p>
        {toBuild && !ent.plan && <p className={ps.notice} role="status">Choose a plan and Geekie starts on your idea straight after. Your idea is saved.</p>}
        {picked && !cancelled && <p className={ps.notice} role="status"><span>You picked <b>{picked.name}</b>. {current ? 'Upgrade below to switch from your current plan.' : `Press “${picked.cta}” to pay securely with Stripe. Cancel any time.`}</span></p>}
        {cancelled && <p className={ps.notice}>Checkout was cancelled. Nothing was charged.</p>}
        {topped && <p className={ps.notice} role="status">Done: your extra messages are added.</p>}
        {topUp && <BuildTopUp messages={topUp.messages} price={topUpPrice(topUp)} canPay={(role === 'owner' || role === 'billing') && isStripeConfigured()} projectId={projectId} />}
        <BuildPlans plans={plans} current={current} canPay={role === 'owner' || role === 'billing'} billingOn={isStripeConfigured()} projectId={projectId} toBuild={toBuild} picked={picked?.slug ?? null} />
      </div>
    </>
  );
}
