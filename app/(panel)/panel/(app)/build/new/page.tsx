import { notFound } from 'next/navigation';
import { buildOpen } from '@/lib/build/flags';
import { BuildStart } from '@/components/build/BuildStart';

export const metadata = { title: 'New project · Build' };

/** "New project" inside the portal: the idea box and the free plan preview, then "Build it". */
export default function NewBuildPage() {
  if (!buildOpen()) notFound();
  return (
    <div style={{ maxWidth: 860, width: '100%' }}>
      <BuildStart signedIn />
    </div>
  );
}
