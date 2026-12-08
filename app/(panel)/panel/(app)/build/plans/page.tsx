import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { PageHead } from '@/components/panel/ui';
import { BuildPlans, type BuildPlanCard } from '@/components/build/BuildPlans';
import { getPayloadClient, requirePanel } from '@/lib/panel/session';
import { isStripeConfigured } from '@/lib/billing/stripe';
import { fulfilCheckoutSession } from '@/lib/billing/fulfil';
import { buildOpen } from '@/lib/build/flags';
import { buildEntitlements } from '@/lib/build/plans';
import { creditBalance } from '@/lib/build/credits';
import ps from '@/components/build/plans.module.css';

export const metadata = { title: 'Plans · Build' };

export default async function BuildPlansPage({ searchParams }: { searchParams: Promise<{ session_id?: string; cancelled?: string; project?: string }> }) {
  if (!buildOpen()) notFound();
  const { session_id, cancelled, project } = await searchParams;
  const { organisation, role } = await requirePanel();
  const payload = await getPayloadClient();
  const projectId = Number.isInteger(Number(project)) && Number(project) > 0 ? Number(project) : null;

  if (session_id && isStripeConfigured()) {
    // Back from Stripe Checkout: confirm now rather than waiting for the webhook, then back to building
    const svc = await fulfilCheckoutSession(payload, session_id).catch((err) => { console.error('[build] checkout fulfil failed', err); return null; });
    const orgId = svc ? (typeof svc.organisation === 'object' ? svc.organisation.id : svc.organisation) : null;
    if (svc && orgId === organisation.id) redirect(projectId ? `/panel/build/${projectId}` : '/panel/build?welcome=1');
  }

  const [{ docs }, ent, credits] = await Promise.all([
    payload.find({ collection: 'plans', where: { and: [{ product: { equals: 'build' } }, { active: { equals: true } }] }, sort: 'sortOrder', limit: 20, depth: 0, overrideAccess: true }),
    buildEntitlements(payload, organisation.id),
    creditBalance(payload, organisation.id),
  ]);
  const plans: BuildPlanCard[] = docs.map((d) => ({ slug: d.slug, name: d.name, price: d.monthlyPrice, blurb: d.blurb, features: (d.features ?? []).map((f) => f.text), cta: d.cta, featured: !!d.featured }));
  const current = ent.plan ? { slug: ent.plan.slug, price: ent.plan.monthlyPrice } : null;

  return (
    <>
      <PageHead
        title="Build plans"
        lead="Every message builds or changes something. You never pay more than your plan."
        action={<Link href={projectId ? `/panel/build/${projectId}` : '/panel/build'} className="btn btn--light btn--sm">Back to {projectId ? 'your project' : 'projects'}</Link>}
      />
      <div className={ps.wrap}>
        <p className={ps.status}>
          <span>Plan: <b>{ent.plan ? ent.plan.name : 'none yet'}</b>{ent.state === 'grace' ? ' (payment overdue)' : ''}</span>
          <span>Messages left: <b>{credits}</b></span>
          {ent.plan && <span>Live sites: <b>{ent.liveSites === Infinity ? 'unlimited' : ent.liveSites}</b></span>}
        </p>
        {cancelled && <p className={ps.notice}>Checkout was cancelled. Nothing was charged.</p>}
        <BuildPlans plans={plans} current={current} canPay={role === 'owner' || role === 'billing'} billingOn={isStripeConfigured()} projectId={projectId} />
      </div>
    </>
  );
}
