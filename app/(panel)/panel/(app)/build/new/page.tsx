import { notFound } from 'next/navigation';
import { buildOpen } from '@/lib/build/flags';
import { requirePanel } from '@/lib/panel/session';
import { buildAccess } from '@/lib/build/ready';
import { BuildStart } from '@/components/build/BuildStart';

export const metadata = { title: 'New project · Geekie' };

/** "New project" inside the portal: the idea box and the plan preview (no AI until the account has a plan), then "Build it". */
export default async function NewBuildPage() {
  if (!buildOpen()) notFound();
  await requirePanel();
  const { ready, database } = await buildAccess();
  return (
    <div style={{ maxWidth: 860, width: '100%' }}>
      <BuildStart signedIn ready={ready} database={database} />
    </div>
  );
}
