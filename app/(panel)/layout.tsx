import type { Metadata } from 'next';
import { fontVars } from '@/lib/fonts';
import { comingSoonGate } from '@/lib/coming-soon';
import { consentRegion, trackingConfig } from '@/lib/tracking/config';
import { Tracking } from '@/components/tracking/Tracking';
import '../styles/globals.css';

// Every panel page depends on who is signed in — never prerender.
export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: { default: 'Panel — RemoteGeeks', template: '%s — RemoteGeeks' },
  icons: { icon: '/images/mark-dark.png' },
  robots: { index: false, follow: false },
};

/** Root layout for the customer panel (separate from the marketing site's header/footer). */
export default async function PanelRootLayout({ children }: { children: React.ReactNode }) {
  await comingSoonGate(); // coming soon mode: only staff get in
  const tracking = trackingConfig();
  const region = tracking ? await consentRegion() : 'opt-in';
  return (
    <html lang="en" className={fontVars}>
      <body>
        {children}
        {tracking && <Tracking cfg={tracking} region={region} privacyUrl={`${process.env.NEXT_PUBLIC_SERVER_URL || ''}/legal/privacy`} />}
      </body>
    </html>
  );
}
