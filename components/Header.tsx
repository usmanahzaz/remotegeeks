'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import type { site as SiteContent } from '@/content/site';
import { Icon } from './Icon';
import styles from './Header.module.css';

/** `lead`: an item put first in the menu from code (Geekie while the builder home is on), whatever the CMS menu says */
export function Header({ site, lead }: { site: typeof SiteContent; lead?: { label: string; href: string; tag?: string } }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const pathname = usePathname();
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Close menus on navigation / Escape
  useEffect(() => { setMenuOpen(false); setMobileOpen(false); }, [pathname]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setMenuOpen(false); setMobileOpen(false); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Small hover-intent delay so the dropdown doesn't flicker when the pointer crosses the gap
  const open = () => { if (closeTimer.current) clearTimeout(closeTimer.current); setMenuOpen(true); };
  const close = () => { closeTimer.current = setTimeout(() => setMenuOpen(false), 120); };

  const isActive = (href: string) => !href.includes('#') && href !== '/' && pathname.startsWith(href);
  const { hostingMenu } = site;
  // The dropdown sits where the menu has an item with href "#menu" (first, if there isn't one)
  const hasMenuSlot = site.nav.some((l) => l.href === '#menu');
  const dropdown = (key: string) => (
      <div key={key} className={styles.dropdownWrap} onMouseEnter={open} onMouseLeave={close}>
        <button
          className="nav-link"
          aria-expanded={menuOpen}
          aria-haspopup="true"
          onClick={() => setMenuOpen((v) => !v)}
        >
          {hostingMenu.label}
          <Icon name="chevron" size={12} strokeWidth={2.4} className={`${styles.chev} ${menuOpen ? styles.chevOpen : ''}`} />
        </button>
        {menuOpen && (
          <div className={styles.dropdownPos}>
            <div className={`drop ${styles.dropdown}`}>
              <div className={styles.dropdownGrid}>
                {hostingMenu.items.map((item) => (
                  <Link key={item.href} href={item.href} className={styles.dropItem}>
                    <span className="icon-tile icon-tile--accent">
                      <Icon name={item.icon} stroke="var(--accent)" />
                    </span>
                    <span className={styles.dropText}>
                      <span className={styles.dropTitle}>{item.label}</span>
                      <span className={styles.dropDesc}>{item.text}</span>
                    </span>
                  </Link>
                ))}
              </div>
              <div className={styles.dropFooter}>
                <span>{hostingMenu.footerText}</span>
                <Link href={hostingMenu.footerLink.href} className="link-inline">{hostingMenu.footerLink.label}</Link>
              </div>
            </div>
          </div>
        )}
      </div>
  );

  return (
    <header className={`${styles.header} ${scrolled ? styles.scrolled : ''}`}>
      <div className={`wrap ${styles.bar}`}>
        <Link href="/" aria-label={`${site.name} home`} className={styles.logo}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={site.logo} alt={site.name} />
        </Link>

        <nav className={`desk-only ${styles.nav}`} aria-label="Primary">
          {lead && (
            <Link href={lead.href} className={`nav-link ${styles.lead} ${isActive(lead.href) ? styles.active : ''}`}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3l1.9 5.6L19.5 10l-5.6 1.9L12 17.5l-1.9-5.6L4.5 10l5.6-1.4z" /></svg>
              {lead.label}
              {lead.tag && <span className={styles.leadTag}>{lead.tag}</span>}
            </Link>
          )}
          {!hasMenuSlot && dropdown('menu')}
          {site.nav.map((l) =>
            l.href === '#menu' ? (
              dropdown(l.href)
            ) : (
              <Link key={l.href} href={l.href} className={`nav-link ${isActive(l.href) ? styles.active : ''}`}>
                {l.label}
              </Link>
            ),
          )}
        </nav>

        <div className={`desk-only ${styles.actions}`}>
          <Link href={site.loginHref} className="nav-link">Login</Link>
          <Link href={site.getStartedHref} className="btn btn--dark btn--sm">Get Started</Link>
        </div>

        <button
          className={`mob-only ${styles.burger}`}
          aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
          aria-expanded={mobileOpen}
          onClick={() => setMobileOpen((v) => !v)}
        >
          <Icon name={mobileOpen ? 'close' : 'menu'} size={20} strokeWidth={2} />
        </button>
      </div>

      {mobileOpen && (
        <div className={`mob-only drop ${styles.mobile}`}>
          {[...(lead ? [lead] : []), ...(hasMenuSlot ? site.nav.flatMap((l) => (l.href === '#menu' ? hostingMenu.items : [l])) : [...hostingMenu.items, ...site.nav])].map((l) => (
            <Link key={l.label} href={l.href} className={styles.mobileLink}>
              {l.label}
              <Icon name="arrow" size={16} strokeWidth={2} />
            </Link>
          ))}
          <div className={styles.mobileActions}>
            <Link href={site.loginHref} className="btn btn--light">Login</Link>
            <Link href={site.getStartedHref} className="btn btn--dark">Get Started</Link>
          </div>
        </div>
      )}
    </header>
  );
}
