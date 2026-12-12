import { notFound } from 'next/navigation';
import { getPayloadClient, requirePanel } from '@/lib/panel/session';
import { buildOpen, previewOrigin } from '@/lib/build/flags';
import { creditBalance } from '@/lib/build/credits';
import { liveState } from '@/lib/build/live';
import { buildEntitlements } from '@/lib/build/plans';
import { Builder, type BuilderMessage } from '@/components/build/Builder';
import type { BuildStep } from '@/lib/build/agent';
import type { Files } from '@/lib/build/template';

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  return { title: `Project #${(await params).id} · Geekie` };
}

export default async function BuilderPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ files?: string }> }) {
  if (!buildOpen()) notFound();
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const { organisation, customer, role } = await requirePanel();
  const payload = await getPayloadClient();
  const { docs } = await payload.find({ collection: 'build-projects', where: { and: [{ id: { equals: id } }, { organisation: { equals: organisation.id } }] }, limit: 1, depth: 0, user: customer, overrideAccess: false });
  const project = docs[0];
  if (!project) notFound();
  const [msgs, versions, credits, live, ent] = await Promise.all([
    payload.find({ collection: 'build-messages', where: { project: { equals: id } }, sort: '-createdAt', limit: 60, depth: 0, overrideAccess: true }),
    payload.find({ collection: 'build-versions', where: { project: { equals: id } }, sort: '-number', limit: 50, depth: 0, overrideAccess: true, select: { number: true, summary: true, createdAt: true } }),
    creditBalance(payload, organisation.id),
    liveState(payload, project),
    buildEntitlements(payload, organisation.id),
  ]);
  // Photos and videos added with the idea on the home page, uploaded by /build: the first build uses them
  const startFiles = (project.version ?? 0) === 0 ? String((await searchParams).files ?? '').split(',').filter((n) => /^[a-z]-[0-9a-f]{24}\.[a-z0-9]{2,5}$/.test(n)).slice(0, 6) : [];
  const messages: BuilderMessage[] = msgs.docs.reverse().map((m) => ({ id: m.id, role: m.role, text: m.text, steps: (m.steps as BuildStep[] | null) ?? [], version: m.version ?? null, failed: m.status === 'failed', at: m.createdAt }));
  return (
    <Builder
      project={{ id: project.id, name: project.name, version: project.version ?? 0, files: (project.files ?? {}) as Files }}
      messages={messages}
      versions={versions.docs.map((v) => ({ number: v.number, summary: v.summary ?? '', at: v.createdAt }))}
      credits={credits}
      canEdit={role === 'owner' || role === 'developer'}
      previewOrigin={previewOrigin()}
      live={live}
      canDownload={ent.code}
      startFiles={startFiles}
    />
  );
}
