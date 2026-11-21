import Link from 'next/link';
import { Icon } from '@/components/Icon';
import s from '@/components/panel/panel.module.css';

/** Split layout for sign-in, sign-up and password screens. */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className={s.auth}>
      <div className={s.authMain}>
        <Link href="/" className={s.authLogo} aria-label="RemoteGeeks home">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/images/logo.png" alt="RemoteGeeks" />
        </Link>
        <div className={s.authBody}>
          <div className={`enter ${s.authCard}`}>{children}</div>
        </div>
        <p className={s.authLegal}>© 2026 RemoteGeeks · <Link href="/contact" className="link-inline" style={{ fontWeight: 500 }}>Need help?</Link></p>
      </div>
      <aside className={s.authArt} aria-hidden="true">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="pan" src="/images/hero-bg.jpg" alt="" />
        <div className={`enter ${s.authArtCard}`} style={{ ['--delay' as string]: '200ms' }}>
          <p>Websites and applications, one account.</p>
          <ul>
            {['cPanel hosting with one-click sign-in', 'Deploy apps straight from GitHub', 'One bill, one support team'].map((t) => (
              <li key={t}><Icon name="check" size={16} stroke="var(--peach)" strokeWidth={2.2} />{t}</li>
            ))}
          </ul>
        </div>
      </aside>
    </div>
  );
}
