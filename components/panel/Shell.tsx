'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { Icon, type IconName } from '@/components/Icon';
import { logOut } from '@/lib/panel/actions';
import s from './panel.module.css';

type NavItem = { label: string; href?: string; icon: IconName; soon?: string };

/** Sidebar navigation. Items marked `soon` arrive in later milestones. */
const NAV: { label?: string; items: NavItem[] }[] = [
  { items: [{ label: 'Overview', href: '/panel', icon: 'layers' }] },
  {
    label: 'Hosting',
    items: [
      { label: 'Websites', icon: 'globe', soon: 'M2' },
      { label: 'Cloud projects', icon: 'cloud', soon: 'M5' },
      { label: 'Domains', icon: 'pin', soon: 'M8' },
    ],
  },
  {
    label: 'Account',
    items: [
      { label: 'Billing', href: '/panel/billing', icon: 'briefcase' },
      { label: 'Support', icon: 'headset', soon: 'M3' },
      { label: 'Team', icon: 'code', soon: 'M7' },
      { label: 'Settings', href: '/panel/settings', icon: 'sliders' },
    ],
  },
];

const initials = (text: string) =>
  text.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('') || '?';

export function Shell({
  customer,
  organisation,
  role,
  children,
}: {
  customer: { name: string; email: string };
  organisation: { name: string };
  role: string;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [pathname]);

  const current = NAV.flatMap((g) => g.items).find((i) => i.href && (i.href === '/panel' ? pathname === '/panel' : pathname.startsWith(i.href)));

  return (
    <div className={s.shell}>
      {open && <div className={s.scrim} onClick={() => setOpen(false)} aria-hidden="true" />}
      <aside className={`${s.sidebar} ${open ? s.sidebarOpen : ''}`} aria-label="Panel navigation">
        <Link href="/" className={s.sideLogo} aria-label="RemoteGeeks website">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/images/logo.png" alt="RemoteGeeks" />
        </Link>
        <div className={s.orgChip}>
          <span className={s.orgAvatar}>{initials(organisation.name)}</span>
          <span className={s.orgText}>
            <span className={s.orgName}>{organisation.name}</span>
            <span className={s.orgRole}>{role}</span>
          </span>
        </div>
        <nav className={s.nav}>
          {NAV.map((group, gi) => (
            <div key={gi} className={s.nav}>
              {group.label && <span className={s.navLabel}>{group.label}</span>}
              {group.items.map((item) =>
                item.href ? (
                  <Link key={item.label} href={item.href} className={`${s.navItem} ${current === item ? s.navActive : ''}`} aria-current={current === item ? 'page' : undefined}>
                    <Icon name={item.icon} size={17} />{item.label}
                  </Link>
                ) : (
                  <span key={item.label} className={`${s.navItem} ${s.navSoon}`} title={`Coming in milestone ${item.soon?.slice(1)}`}>
                    <Icon name={item.icon} size={17} />{item.label}<span className={s.soon}>Soon</span>
                  </span>
                ),
              )}
            </div>
          ))}
        </nav>
        <div className={s.sideFoot}>
          <div className={s.userRow}>
            <span className={s.userAvatar}>{initials(customer.name)}</span>
            <span className={s.userText}><span>{customer.name}</span><span>{customer.email}</span></span>
          </div>
          <form action={logOut}>
            <button type="submit" className={s.navItem} style={{ width: '100%', border: 0, background: 'transparent', cursor: 'pointer' }}>
              <Icon name="arrow" size={17} />Sign out
            </button>
          </form>
        </div>
      </aside>

      <div className={s.main}>
        <header className={s.topbar}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <button className={s.menuBtn} onClick={() => setOpen(true)} aria-label="Open navigation" aria-expanded={open}>
              <Icon name="menu" size={18} strokeWidth={2} />
            </button>
            <span className={s.crumbs}>{organisation.name}<span aria-hidden="true">/</span><strong>{current?.label ?? 'Panel'}</strong></span>
          </div>
          <Link href="/#pricing" className="btn btn--dark btn--sm">New service</Link>
        </header>
        <main className={s.content}>{children}</main>
      </div>
    </div>
  );
}
