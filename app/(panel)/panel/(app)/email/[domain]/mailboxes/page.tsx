import Link from 'next/link';
import { notFound } from 'next/navigation';
import { EmailAdminButton, Mailboxes } from '@/components/email/manage';
import { Notice } from '@/components/panel/forms';
import { PageHead, Section } from '@/components/panel/ui';
import { emailAdminEmbed } from '@/lib/email/actions';
import { getPayloadClient, requirePanel } from '@/lib/panel/session';
import { getEmailProvider } from '@/lib/suppliers';
import x from '@/components/email/setup.module.css';

export async function generateMetadata({ params }: { params: Promise<{ domain: string }> }) {
  return { title: `Mailboxes · ${decodeURIComponent((await params).domain)}` };
}

/** Portal → Email → Manage mailboxes. Uses the provider's API where it can, its embeddable admin otherwise. */
export default async function ManageMailboxesPage({ params }: { params: Promise<{ domain: string }> }) {
  const domain = decodeURIComponent((await params).domain).toLowerCase();
  const { organisation, role } = await requirePanel();
  const payload = await getPayloadClient();
  const { docs } = await payload.find({ collection: 'services', where: { product: { equals: 'email' }, domain: { equals: domain }, organisation: { equals: organisation.id }, status: { not_equals: 'cancelled' } }, limit: 1, depth: 0, overrideAccess: true });
  const svc = docs[0];
  if (!svc) notFound();
  const canManage = role === 'owner' || role === 'developer';
  const provider = await getEmailProvider(payload);
  const seats = svc.quantity ?? 1;
  const back = <div className="enter"><Link href={`/panel/email/${domain}`} className="link-arrow" style={{ fontSize: 14, color: 'var(--muted)' }}>← {domain}</Link></div>;

  if (!canManage) return (<>{back}<PageHead title="Manage mailboxes" /><Notice tone="info">Only owners and developers can manage mailboxes.</Notice></>);

  // Providers with a mailbox API: manage right here
  if (provider?.manageMailboxes && svc.supplierOrderId) {
    const mailboxes = await provider.listMailboxes(svc.supplierOrderId, domain).catch(() => []);
    return (
      <>
        {back}
        <PageHead title="Manage mailboxes" lead={`${mailboxes.length} of ${seats} mailboxes in use on ${domain}.`} />
        <Section title="Mailboxes"><Mailboxes domain={domain} mailboxes={mailboxes} seats={seats} canManage /></Section>
      </>
    );
  }

  const embed = svc.supplierOrderId ? await emailAdminEmbed(domain) : { error: 'Your mailbox is still being set up. Check back in a few minutes.' };
  return (
    <>
      {back}
      <PageHead
        title="Manage mailboxes"
        lead={`Create addresses, reset passwords and remove mailboxes for ${domain}. Your plan includes ${seats} mailbox${seats > 1 ? 'es' : ''} — add more from the email overview.`}
        action={<EmailAdminButton domain={domain} />}
      />
      {embed.url ? (
        <div className={`enter ${x.embedWrap}`}>
          <iframe src={embed.url} title={`Mailbox management for ${domain}`} className={x.embed} referrerPolicy="no-referrer" allow="clipboard-write" />
        </div>
      ) : (
        <Notice tone="info">{embed.error} You can also open mailbox management in a new tab with the button above.</Notice>
      )}
      <p style={{ fontSize: 13, color: 'var(--muted)' }}>Mailbox management is provided by our email platform partner. If the panel above doesn’t load in your browser, use “Open in a new tab”.</p>
    </>
  );
}
