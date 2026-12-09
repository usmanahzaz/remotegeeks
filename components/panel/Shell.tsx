'use client';

import Link, { useLinkStatus } from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Icon, type IconName } from '@/components/Icon';
import { logOut } from '@/lib/panel/actions';
import s from './panel.module.css';

type NavItem = { label: string; href: string; icon: IconName };

/**
 * Sidebar navigation. Every product is always listed (the sidebar is where the next one is found); the ones the
 * account has show how many, the others are quieter. "My services" is the list of everything bought, so it sits
 * with the account, not with the products.
 */
const NAV: { label?: string; items: NavItem[] }[] = [
  { items: [{ label: 'Overview', href: '/panel', icon: 'layout' }] },
  {
    label: 'Products',
    items: [
      { label: 'Geekie', href: '/panel/build', icon: 'sparkle' },
      { label: 'Domains', href: '/panel/domains', icon: 'globe' },
      { label: 'Premium Email', href: '/panel/email', icon: 'mail' },
      { label: 'Google Workspace', href: '/panel/workspace', icon: 'drive' },
      { label: 'Launchpad', href: '/panel/launchpad', icon: 'rocket' },
    ],
  },
  {
    label: 'Account',
    items: [
      { label: 'My services', href: '/panel/services', icon: 'box' },
      { label: 'Billing & Payments', href: '/panel/billing', icon: 'briefcase' },
      { label: 'Support', href: '/panel/support', icon: 'headset' },
      { label: 'Account Settings', href: '/panel/settings', icon: 'sliders' },
    ],
  },
];

const NEW_MENU: { label: string; text: string; href: string; icon: IconName }[] = [
  { label: 'Build with Geekie', text: 'Describe a website or app and Geekie builds it', href: '/panel/build/new', icon: 'sparkle' },
  { label: 'Register a domain', text: 'Find and buy a new name', href: '/panel/domains?new=register', icon: 'search' },
  { label: 'Transfer a domain', text: 'Move a domain you own to us', href: '/panel/domains?new=transfer', icon: 'migrate' },
  { label: 'Premium Email', text: 'Business email on your domain', href: '/panel/email/new', icon: 'mail' },
  { label: 'Google Workspace', text: 'Gmail, Drive, Meet and Docs', href: '/panel/workspace/new', icon: 'drive' },
  { label: 'Deploy an app', text: 'From GitHub, a zip of your files, or your AI tool', href: '/panel/launchpad/new', icon: 'rocket' },
];

const initials = (text: string) =>
  text.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('') || '?';

/** On portal.<domain> the URL has no /panel prefix; normalise so matching works on both hosts. */
const toPanelPath = (p: string) => (p.startsWith('/panel') ? p : `/panel${p === '/' ? '' : p}`);

/** Small dot shown on a nav item while its page is loading. */
function Pending() {
  const { pending } = useLinkStatus();
  return <span className={`${s.navPending} ${pending ? s.navPendingOn : ''}`} aria-hidden="true" />;
}

export function Shell({
  customer,
  organisation,
  role,
  launchpad = true,
  build = false,
  counts = {},
  children,
}: {
  /** Per product link: how many the account has (0 = none yet, null = has it, nothing to count). Missing = unknown. */
  counts?: Record<string, number | null>;
  customer: { name: string; email: string };
  organisation: { name: string };
  role: string;
  /** Show Launchpad in the menus (hidden on live while it is in preview). */
  launchpad?: boolean;
  build?: boolean;
  children: ReactNode;
}) {
  const hidden = (href: string) => (!launchpad && href.startsWith('/panel/launchpad')) || (!build && href.startsWith('/panel/build'));
  const nav = NAV.map((g) => ({ ...g, items: g.items.filter((i) => !hidden(i.href)) }));
  const newMenu = NEW_MENU.filter((m) => !hidden(m.href));
  const pathname = toPanelPath(usePathname());
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => { setOpen(false); setMenu(false); }, [pathname]);

  // Full-width pages (the Geekie workspace) start with the menu hidden. Hiding or showing it is remembered,
  // separately for full-width pages and the rest. Desktop only: on small screens the menu is a drawer.
  const wide = /^\/panel\/build\/\d+/.test(pathname);
  const sideKey = wide ? 'rg-nav-wide' : 'rg-nav';
  const [collapsed, setCollapsed] = useState(wide);
  useEffect(() => {
    const saved = window.localStorage.getItem(sideKey);
    setCollapsed(saved ? saved === 'hidden' : wide);
  }, [sideKey, wide]);
  const toggleSide = () => setCollapsed((c) => { window.localStorage.setItem(sideKey, c ? 'shown' : 'hidden'); return !c; });

  useEffect(() => {
    if (!menu) return;
    const onDown = (e: MouseEvent) => { if (!menuRef.current?.contains(e.target as Node)) setMenu(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenu(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [menu]);

  const items = nav.flatMap((g) => g.items);
  const current = items.find((i) => (i.href === '/panel' ? pathname === '/panel' : pathname.startsWith(i.href)));

  return (
    <div className={`${s.shell} ${collapsed ? s.shellCollapsed : ''}`}>
      {open && <div className={s.scrim} onClick={() => setOpen(false)} aria-hidden="true" />}
      <aside className={`${s.sidebar} ${open ? s.sidebarOpen : ''}`} aria-label="Portal navigation">
        <div className={s.sideTop}>
          <Link href="/panel" className={s.sideLogo} aria-label="RemoteGeeks portal home">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/images/logo.png" alt="RemoteGeeks" />
          </Link>
          <button className={s.closeBtn} onClick={() => setOpen(false)} aria-label="Close navigation">
            <Icon name="close" size={16} strokeWidth={2} />
          </button>
        </div>
        <div className={s.orgChip}>
          <span className={s.orgAvatar}>{initials(organisation.name)}</span>
          <span className={s.orgText}>
            <span className={s.orgName}>{organisation.name}</span>
            <span className={s.orgRole}>{role}</span>
          </span>
        </div>
        <nav className={s.nav}>
          {nav.map((group, gi) => (
            <div key={gi} className={s.navGroup}>
              {group.label && <span className={s.navLabel}>{group.label}</span>}
              {group.items.map((item) => {
                const n = counts[item.href];
                const none = n === 0 && current !== item;
                return (
                  <Link
                    key={item.label}
                    href={item.href}
                    className={`${s.navItem} ${current === item ? s.navActive : ''} ${none ? s.navNone : ''}`}
                    aria-current={current === item ? 'page' : undefined}
                    title={none ? `You don’t have ${item.label} yet` : undefined}
                  >
                    <Icon name={item.icon} size={17} />
                    <span>{item.label}</span>
                    <Pending />
                    {typeof n === 'number' && n > 0 && <span className={s.navCount} aria-label={`${n} in your account`}>{n > 99 ? '99+' : n}</span>}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>
        <div className={s.sideFoot}>
          <div className={s.userRow}>
            <span className={s.userAvatar}>{initials(customer.name)}</span>
            <span className={s.userText}><span>{customer.name}</span><span>{customer.email}</span></span>
          </div>
          <form action={logOut}>
            <button type="submit" className={`${s.navItem} ${s.navButton}`}>
              <Icon name="arrow" size={17} />Sign out
            </button>
          </form>
        </div>
      </aside>

      <div className={s.main}>
        <header className={s.topbar}>
          <div className={s.topLeft}>
            <button className={s.menuBtn} onClick={() => setOpen(true)} aria-label="Open navigation" aria-expanded={open}>
              <Icon name="menu" size={18} strokeWidth={2} />
            </button>
            <button className={s.sideToggle} onClick={toggleSide} aria-label={collapsed ? 'Show the menu' : 'Hide the menu'} title={collapsed ? 'Show the menu' : 'Hide the menu'} aria-expanded={!collapsed}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2.5" /><path d="M9.5 4v16" /></svg>
            </button>
            <span className={s.crumbs}>
              <span className={s.crumbOrg}>{organisation.name}</span>
              <span aria-hidden="true" className={s.crumbOrg}>/</span>
              <strong>{current?.label ?? (pathname.startsWith('/panel/orders') ? 'Orders' : 'Portal')}</strong>
            </span>
          </div>
          <div className={s.newWrap} ref={menuRef}>
            <button className="btn btn--dark btn--sm" onClick={() => setMenu((m) => !m)} aria-expanded={menu} aria-haspopup="menu">
              <Icon name="plus" size={15} strokeWidth={2.2} />New
            </button>
            {menu && (
              <div className={s.newMenu} role="menu">
                {newMenu.map((m) => (
                  <Link key={m.label} href={m.href} className={s.newItem} role="menuitem">
                    <span className="icon-tile icon-tile--sm"><Icon name={m.icon} size={15} /></span>
                    <span className={s.newText}><span>{m.label}</span><span>{m.text}</span></span>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </header>
        <main className={`${s.content} ${wide ? s.contentWide : ''}`} key={pathname}>{children}</main>
      </div>
    </div>
  );
}
