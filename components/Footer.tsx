import Link from 'next/link';
import type { site as SiteContent } from '@/content/site';
import styles from './Footer.module.css';

export function Footer({ site }: { site: typeof SiteContent }) {
  return (
    <footer className={styles.footer}>
      <div className={`wrap ${styles.inner}`}>
        <div className={styles.top}>
          <div className={styles.brand}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={site.logo} alt={site.name} />
            <span>{site.description}</span>
            <a href="https://digitalotters.ae" target="_blank" rel="noopener" className={styles.maker} aria-label="A company by Digital Otters (opens digitalotters.ae)">
              <span className={styles.makerBy}>A company by</span>
              <span className={styles.makerName}>
                Digital <em>Otters</em>
                <svg className={styles.makerArrow} viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17 17 7M9 7h8v8" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
              </span>
            </a>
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
          <span>{site.footer.copyright}</span>
          <span>{site.tagline}</span>
        </div>
      </div>
    </footer>
  );
}
