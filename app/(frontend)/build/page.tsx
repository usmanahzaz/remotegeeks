import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { buildOpen } from '@/lib/build/flags';
import { buildEntitlements } from '@/lib/build/plans';
import { getCustomer, getPayloadClient, requirePanel } from '@/lib/panel/session';
import { BuildStart } from '@/components/build/BuildStart';

export const metadata: Metadata = { title: 'Build', robots: { index: false, follow: false } };

/**
 * Where the home page prompt box leads: the free plan preview, then "Build it" (signed in) or "Sign up to build it".
 * Hidden on live until Build launches (lib/build/flags.ts).
 */
export default async function BuildPage() {
  if (!buildOpen()) notFound();
  const customer = await getCustomer().catch(() => null);
  // Signed in on a plan with a database: the plan preview says it's included (no redirect from here if not set up)
  const org = customer ? await requirePanel().then((p) => p.organisation.id, () => null) : null;
  const database = org ? (await buildEntitlements(await getPayloadClient(), org)).database : false;
  return (
    <section className="section" style={{ paddingTop: 64 }}>
      <div className="wrap" style={{ maxWidth: 860 }}>
        <BuildStart signedIn={!!customer} database={database} />
      </div>
    </section>
  );
}
