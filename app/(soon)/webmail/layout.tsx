import type { Metadata } from 'next';
import { fontVars } from '@/lib/fonts';
import '../../styles/globals.css';

export const metadata: Metadata = {
  title: 'Webmail — RemoteGeeks',
  description: 'Sign in to your RemoteGeeks Professional Email.',
  icons: { icon: '/images/mark-dark.png' },
};

export default function WebmailLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={fontVars}>
      <body>{children}</body>
    </html>
  );
}
