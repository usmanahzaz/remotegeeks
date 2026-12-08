import { audit } from '@/cms/audit';
import { allowed } from '@/lib/rate-limit';
import { getPayloadClient, requirePanel } from '@/lib/panel/session';
import { buildOpen } from '@/lib/build/flags';
import { buildEntitlements } from '@/lib/build/plans';
import { codeZip } from '@/lib/build/download';
import type { Files } from '@/lib/build/template';

export const dynamic = 'force-dynamic';

const text = (status: number, body: string) => new Response(body, { status, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'private, no-store' } });

/**
 * Download a Build project's code (the current version) as a zip. Starter plans and up; owners and developers of the
 * account that owns the project. Signed out: the panel's normal sign-in redirect.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!buildOpen()) return text(404, 'Not found');
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id < 1) return text(404, 'Not found');
  const { organisation, customer, role } = await requirePanel();
  if (role !== 'owner' && role !== 'developer') return text(403, 'Only account owners and developers can download the code.');
  if (!(await allowed('buildcode', String(organisation.id)))) return text(429, 'Too many downloads. Try again in a little while.');
  const payload = await getPayloadClient();
  const { docs } = await payload.find({ collection: 'build-projects', where: { and: [{ id: { equals: id } }, { organisation: { equals: organisation.id } }] }, limit: 1, depth: 0, overrideAccess: true });
  const project = docs[0];
  if (!project) return text(404, 'Not found');
  const ent = await buildEntitlements(payload, organisation.id);
  if (!ent.code) return text(403, 'Downloading the code comes with the Starter plan and up.');
  if (!project.version) return text(409, 'There’s nothing to download yet: build the first version first.');

  const { filename, data } = codeZip(project.name, (project.files ?? {}) as Files);
  await audit(payload, { action: 'build.code_downloaded', actorType: 'customer', actorId: String(customer.id), entity: 'build-projects', entityId: String(project.id), meta: { version: project.version } });
  return new Response(data as BodyInit, {
    headers: {
      'Content-Type': 'application/zip',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Content-Length': String(data.length),
      'Cache-Control': 'private, no-store',
      'X-Robots-Tag': 'noindex',
    },
  });
}
