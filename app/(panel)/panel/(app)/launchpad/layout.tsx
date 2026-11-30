import type { ReactNode } from 'react';
import { notFound } from 'next/navigation';
import { NavTabs } from '@/components/launchpad/NavTabs';
import { launchpadVisible } from '@/lib/launchpad/visibility';

export default async function LaunchpadLayout({ children }: { children: ReactNode }) {
  if (!(await launchpadVisible())) notFound();
  return (
    <>
      <NavTabs
        variant="subnav"
        label="Launchpad"
        tabs={[
          { href: '/panel/launchpad', label: 'Projects' },
          { href: '/panel/launchpad/new', label: 'New deployment' },
          { href: '/panel/launchpad/ai-tools', label: 'AI tools' },
          { href: '/panel/launchpad/usage', label: 'Usage' },
        ]}
      />
      {children}
    </>
  );
}
