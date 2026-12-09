import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PageHead, EmptyState } from '@/components/panel/ui';
import { getPayloadClient, requirePanel } from '@/lib/panel/session';
import { buildOpen } from '@/lib/build/flags';
import { creditBalance, ensureTestCredits } from '@/lib/build/credits';
import ps from '@/components/build/plans.module.css';

export const metadata = { title: 'Geekie' };

export default async function BuildProjectsPage({ searchParams }: { searchParams: Promise<{ deleted?: string }> }) {
  if (!buildOpen()) notFound();
  const { organisation, customer } = await requirePanel();
  const deleted = (await searchParams).deleted === '1';
  const payload = await getPayloadClient();
  await ensureTestCredits(payload, organisation.id);
  const [{ docs }, credits] = await Promise.all([
    payload.find({ collection: 'build-projects', where: { organisation: { equals: organisation.id } }, sort: '-updatedAt', limit: 100, depth: 0, user: customer, overrideAccess: false, select: { name: true, status: true, version: true, updatedAt: true, idea: true, app: true, liveVersion: true } }),
    creditBalance(payload, organisation.id),
  ]);
  return (
    <>
      <PageHead
        title="Geekie"
        lead={<>Describe a website or app and Geekie builds it. You own the code. <b>{credits}</b> message{credits === 1 ? '' : 's'} left. <Link href="/panel/build/plans" className="link-inline">Plans</Link></>}
        action={<Link href="/panel/build/new" className="btn btn--dark btn--sm">New project</Link>}
      />
      {deleted && <p className={ps.notice} role="status">Project deleted.</p>}
      {docs.length === 0 ? (
        <EmptyState icon="sparkle" title="Build your first website" text="Describe it in a few sentences. We show you the plan first, then build it.">
          <Link href="/panel/build/new" className="btn btn--dark btn--sm">Start building</Link>
        </EmptyState>
      ) : (
        <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 300px), 1fr))' }}>
          {docs.map((p) => (
            <Link key={p.id} href={`/panel/build/${p.id}`} className="card card--hover" style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 8 }}>
              <strong style={{ fontSize: 17, fontWeight: 600 }}>{p.name}</strong>
              <span className="muted" style={{ fontSize: 14, lineHeight: 1.5, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{p.idea}</span>
              <span style={{ fontSize: 13, color: 'var(--muted-2)' }}>
                {p.status === 'building' ? 'Building…' : p.version ? `Version ${p.version}` : 'Not built yet'}{p.app && p.liveVersion ? ` · Live (version ${p.liveVersion})` : ''} · {new Date(p.updatedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
              </span>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
