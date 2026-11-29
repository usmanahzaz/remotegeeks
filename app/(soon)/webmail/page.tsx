import { WebmailEntry } from './WebmailEntry';

export default async function WebmailPage({ searchParams }: { searchParams: Promise<{ domain?: string; email?: string }> }) {
  const sp = await searchParams;
  const domain = (sp.domain ?? '').toLowerCase().replace(/[^a-z0-9.-]/g, '').slice(0, 253);
  const email = (sp.email ?? '').toLowerCase().replace(/[^a-z0-9.@+_-]/g, '').slice(0, 254);
  // Absolute links so they work on mail.remotegeeks.com too
  const site = (process.env.NEXT_PUBLIC_SERVER_URL ?? '').replace(/\/$/, '');
  return <WebmailEntry domain={domain} email={email} site={site} />;
}
