import type { Metadata } from 'next';
import { fontVars } from '@/lib/fonts';
import '../styles/globals.css';

// Every panel page depends on who is signed in — never prerender.
export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: { default: 'Panel — RemoteGeeks', template: '%s — RemoteGeeks' },
  icons: { icon: '/images/mark.png' },
  robots: { index: false, follow: false },
};

/** Root layout for the customer panel (separate from the marketing site's header/footer). */
export default function PanelRootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={fontVars}>
      <body>{children}</body>
    </html>
  );
}
