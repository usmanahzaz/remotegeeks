import { notFound } from 'next/navigation';
import { buildOpen } from '@/lib/build/flags';
import { buildEntitlements } from '@/lib/build/plans';
import { getPayloadClient, requirePanel } from '@/lib/panel/session';
import { BuildStart } from '@/components/build/BuildStart';

export const metadata = { title: 'New project · Build' };

/** "New project" inside the portal: the idea box and the free plan preview, then "Build it". */
export default async function NewBuildPage() {
  if (!buildOpen()) notFound();
  const { organisation } = await requirePanel();
  const { database } = await buildEntitlements(await getPayloadClient(), organisation.id);
  return (
    <div style={{ maxWidth: 860, width: '100%' }}>
      <BuildStart signedIn database={database} />
    </div>
  );
}
