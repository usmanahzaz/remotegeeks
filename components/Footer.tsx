import Link from 'next/link';
import type { site as SiteContent } from '@/content/site';
import { CookieSettingsLink } from '@/components/tracking/Tracking';
import styles from './Footer.module.css';

export function Footer({ site, cookieSettings = false }: { site: typeof SiteContent; cookieSettings?: boolean }) {
  return (
    <footer className={styles.footer}>
      <div className={`wrap ${styles.inner}`}>
        <div className={styles.top}>
          <div className={styles.brand}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={site.logo} alt={site.name} />
            <span>{site.description}</span>
            {/* Set in code, not the CMS, so it shows everywhere */}
            <p className={styles.parent}>
              <span className={styles.parentMark} aria-hidden="true" />
              <span>A <a href="https://remotegeeks.com/" className={styles.parentLink}>Digital Otters</a> Company</span>
            </p>
          </div>
          <div className={styles.cols}>
            {site.footer.columns.map((col) => (
              <div key={col.title} className={styles.col}>
                <span className={styles.colTitle}>{col.title}</span>
                {col.links.map((l) => (
                  <Link key={l.label} href={l.href} className={styles.link}>{l.label}</Link>
                ))}
              </div>
            ))}
          </div>
        </div>
        <div className={styles.bottom}>
          <span>{site.footer.copyright}{cookieSettings && <> · <CookieSettingsLink /></>}</span>
        </div>
      </div>
    </footer>
  );
}
