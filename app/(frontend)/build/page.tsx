import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { buildOpen } from '@/lib/build/flags';
import { getCustomer } from '@/lib/panel/session';
import { BuildStart } from '@/components/build/BuildStart';

export const metadata: Metadata = { title: 'Build', robots: { index: false, follow: false } };

/**
 * Where the home page prompt box leads: the free plan preview, then "Build it" (signed in) or "Sign up to build it".
 * Hidden on live until Build launches (lib/build/flags.ts).
 */
export default async function BuildPage() {
  if (!buildOpen()) notFound();
  const customer = await getCustomer().catch(() => null);
  return (
    <section className="section" style={{ paddingTop: 64 }}>
      <div className="wrap" style={{ maxWidth: 860 }}>
        <BuildStart signedIn={!!customer} />
      </div>
    </section>
  );
}
