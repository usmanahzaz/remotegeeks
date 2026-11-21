import type { Metadata } from 'next';
import { Header } from '@/components/Header';
import { Footer } from '@/components/Footer';
import { getContent } from '@/lib/cms/get-content';
import { fontVars } from '@/lib/fonts';
import '../styles/globals.css';

// Pages render on request from the CMS, so builds don't need a database connection.
export const dynamic = 'force-dynamic';


export async function generateMetadata(): Promise<Metadata> {
  const site = await getContent('site-settings');
  return {
    title: { default: `${site.name} — Build, deploy and host`, template: `%s — ${site.name}` },
    description: site.description,
    icons: { icon: '/images/mark.png' },
  };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const site = await getContent('site-settings');
  return (
    <html lang="en" className={fontVars}>
      <body>
        <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
          <Header site={site} />
          <main style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>{children}</main>
          <Footer site={site} />
        </div>
      </body>
    </html>
  );
}
