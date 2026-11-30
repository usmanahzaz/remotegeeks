import type { ReactNode } from 'react';
import { NavTabs } from '@/components/launchpad/NavTabs';

export default function LaunchpadLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <NavTabs
        variant="subnav"
        label="Launchpad"
        tabs={[
          { href: '/panel/launchpad', label: 'Projects', exact: false },
          { href: '/panel/launchpad/new', label: 'New deployment' },
        ]}
      />
      {children}
    </>
  );
}
