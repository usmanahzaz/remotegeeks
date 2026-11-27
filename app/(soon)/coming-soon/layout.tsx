import { fontVars } from '@/lib/fonts';
import '../../styles/globals.css';

export const dynamic = 'force-dynamic';

export default function ComingSoonLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={fontVars}>
      <body>{children}</body>
    </html>
  );
}
