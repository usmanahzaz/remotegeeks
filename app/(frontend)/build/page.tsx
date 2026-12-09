import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { buildOpen } from '@/lib/build/flags';
import { buildAccess } from '@/lib/build/ready';
import { BuildStart } from '@/components/build/BuildStart';

export const metadata: Metadata = { title: 'Geekie', robots: { index: false, follow: false } };

/**
 * Where the home page prompt box leads: an outline of the plan (made without AI until the account has a plan), then
 * "Sign up to build it", "Choose a plan to build it" or "Build it". The idea stays in this browser throughout.
 * Hidden on live until Build launches (lib/build/flags.ts).
 */
export default async function BuildPage() {
  if (!buildOpen()) notFound();
  const access = await buildAccess().catch(() => ({ signedIn: false, ready: false, database: false }));
  return (
    <section className="section" style={{ paddingTop: 64 }}>
      <div className="wrap" style={{ maxWidth: 860 }}>
        <BuildStart signedIn={access.signedIn} ready={access.ready} database={access.database} />
      </div>
    </section>
  );
}
