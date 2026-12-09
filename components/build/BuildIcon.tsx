import type { ReactNode } from 'react';
import { Icon, type IconName } from '@/components/Icon';

/**
 * The site's icons plus a few only Build uses. Kept out of lib/icon-names.ts on purpose: that list is also a CMS
 * dropdown, and adding to it changes database enums (needs a migration).
 */
const EXTRA = {
  phone: (<><rect x="7" y="2.5" width="10" height="19" rx="2.5" /><path d="M11 18.5h2" /></>),
  calendar: (<><rect x="3.5" y="5" width="17" height="15.5" rx="2.5" /><path d="M3.5 10h17M8 3v4M16 3v4" /></>),
  download: (<><path d="M12 4v11" /><path d="M7 10l5 5 5-5" /><path d="M5 20h14" /></>),
  tablet: (<><rect x="4.5" y="2.5" width="15" height="19" rx="2.5" /><path d="M11 18.5h2" /></>),
  monitor: (<><rect x="2.5" y="4" width="19" height="13" rx="2" /><path d="M8.5 20.5h7M12 17v3.5" /></>),
  sidebar: (<><rect x="3" y="4" width="18" height="16" rx="2.5" /><path d="M9.5 4v16" /></>),
  users: (<><circle cx="9" cy="8.5" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 5.2a3.5 3.5 0 0 1 0 6.6M18 14.2a6.5 6.5 0 0 1 3.5 5.8" /></>),
} satisfies Record<string, ReactNode>;

export type BuildIconName = IconName | keyof typeof EXTRA;

export function BuildIcon({ name, size = 18, strokeWidth = 1.75, className }: { name: BuildIconName; size?: number; strokeWidth?: number; className?: string }) {
  if (!(name in EXTRA)) return <Icon name={name as IconName} size={size} strokeWidth={strokeWidth} className={className} />;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      {EXTRA[name as keyof typeof EXTRA]}
    </svg>
  );
}
