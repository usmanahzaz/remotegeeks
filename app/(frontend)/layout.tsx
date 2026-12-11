import type { Metadata } from 'next';
import { Header } from '@/components/Header';
import { Footer } from '@/components/Footer';
import { getContent } from '@/lib/cms/get-content';
import { fontVars } from '@/lib/fonts';
import { comingSoonGate, robots } from '@/lib/coming-soon';
import { siteVerification } from '@/lib/seo-verification';
import { consentRegion, trackingConfig } from '@/lib/tracking/config';
import { Tracking } from '@/components/tracking/Tracking';
import { buildOpen } from '@/lib/build/flags';
import { build } from '@/content/build';
import '../styles/globals.css';

// Pages render on request from the CMS, so builds don't need a database connection.
export const dynamic = 'force-dynamic';


export async function generateMetadata(): Promise<Metadata> {
  const [site, verification] = await Promise.all([getContent('site-settings'), siteVerification()]);
  return {
    title: { default: `${site.name} — Build, deploy and host`, template: `%s — ${site.name}` },
    // With Geekie leading the site, the CMS's older one-line description no longer says what we do
    description: buildOpen() ? build.about : site.description,
    icons: { icon: '/images/mark-dark.png' },
    robots,
    verification,
  };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const staffPreview = await comingSoonGate(); // coming soon mode: visitors go to /coming-soon
  const site = await getContent('site-settings');
  const tracking = trackingConfig();
  const region = tracking ? await consentRegion() : 'opt-in';
  return (
    <html lang="en" className={fontVars}>
      <body>
        {staffPreview && (
          <div className="staff-preview-bar">
            {staffPreview === 'preview'
              ? <>Private preview — visitors still see <a href="/coming-soon">the coming soon page</a>. <a href="/api/preview?off=1">Leave preview</a></>
              : <>Coming soon mode is on. Visitors only see <a href="/coming-soon">the coming soon page</a>; you see the full site because you’re signed in to the admin.</>}
          </div>
        )}
        <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
          {/* Geekie (the AI builder) leads the menu while its home page is on; the rest of the menu is the CMS's */}
          <Header site={site} lead={buildOpen() && !site.nav.some((l) => /geekie/i.test(l.label)) ? { label: 'Geekie', href: '/geekie', tag: 'New' } : undefined} />
          <main style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>{children}</main>
          <Footer site={site} cookieSettings={!!tracking} />
        </div>
        {tracking && <Tracking cfg={tracking} region={region} privacyUrl="/legal/privacy" />}
      </body>
    </html>
  );
}
