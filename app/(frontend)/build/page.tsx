import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { buildOpen } from '@/lib/build/flags';
import { IdeaReview } from '@/components/build/IdeaReview';

export const metadata: Metadata = { title: 'Build', robots: { index: false, follow: false } };

/**
 * Where the home page prompt box leads. For now it shows the idea that was typed; the plan preview, sign-up,
 * payment and the builder screen come next (docs/build-plan.md, Phase 1). Hidden on live until Build launches.
 */
export default function BuildPage() {
  if (!buildOpen()) notFound();
  return (
    <section className="section">
      <div className="wrap" style={{ maxWidth: 820 }}>
        <IdeaReview />
      </div>
    </section>
  );
}
