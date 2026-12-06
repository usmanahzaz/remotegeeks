import Link from 'next/link';
import { EmptyState } from '@/components/panel/ui';

export const metadata = { title: 'Not found' };

/** Inside the portal: a page, order, domain or app that doesn't exist (or isn't this account's). Keeps the navigation. */
export default function PortalNotFound() {
  return (
    <div style={{ padding: '48px 0' }}>
      <EmptyState icon="layers" title="We can’t find that" text="It may have been removed, or it belongs to a different account. Everything you have is on your overview.">
        <Link href="/panel" className="btn btn--dark">Back to overview</Link>
        <Link href="/panel/support/new" className="btn btn--light">Get help</Link>
      </EmptyState>
    </div>
  );
}
