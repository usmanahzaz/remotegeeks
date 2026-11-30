'use client';

import { useEffect, useRef } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import s from './portal.module.css';

export type NavTab = { href: string; label: string; soon?: boolean; exact?: boolean };

/** On portal.remotegeeks.com the browser path has no /panel prefix; links keep it (the middleware shortens them). */
const toPanelPath = (p: string) => (p.startsWith('/panel') ? p : `/panel${p === '/' ? '' : p}`);

/** Tab strip that highlights the current section, for layouts (which don't re-render on navigation). */
export function NavTabs({ tabs, variant = 'tabs', label }: { tabs: NavTab[]; variant?: 'tabs' | 'subnav'; label: string }) {
  const path = toPanelPath(usePathname());
  // The most specific matching tab wins (so /apps/x/deployments/1 highlights Deployments, not Overview)
  const active = tabs
    .filter((t) => (t.exact ? path === t.href : path === t.href || path.startsWith(`${t.href}/`)))
    .sort((a, b) => b.href.length - a.href.length)[0];
  const nav = useRef<HTMLElement>(null);
  // Keep the current tab visible when the strip scrolls sideways (phones, many tabs)
  useEffect(() => { nav.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }, [active?.href]);
  return (
    <nav ref={nav} className={variant === 'subnav' ? s.subnav : s.tabs} aria-label={label}>
      {tabs.map((t) => (
        <Link key={t.href} href={t.href} aria-current={active?.href === t.href ? 'page' : undefined}>
          {t.label}{t.soon && <span className={s.soonTag}>soon</span>}
        </Link>
      ))}
    </nav>
  );
}
