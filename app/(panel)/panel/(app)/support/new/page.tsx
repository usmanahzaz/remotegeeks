import Link from 'next/link';
import { NewTicketForm } from '@/components/support/forms';
import { PageHead } from '@/components/panel/ui';
import { PRODUCT_LABEL } from '@/components/panel/ui';
import { TICKET_CATEGORIES } from '@/cms/collections/Tickets';
import { getPayloadClient, requirePanel } from '@/lib/panel/session';

export const metadata = { title: 'New ticket' };

export default async function NewTicketPage({ searchParams }: { searchParams: Promise<{ service?: string }> }) {
  const { service } = await searchParams;
  const { organisation } = await requirePanel();
  const payload = await getPayloadClient();
  const { docs } = await payload.find({ collection: 'services', where: { organisation: { equals: organisation.id }, status: { not_equals: 'cancelled' } }, sort: 'label', limit: 200, depth: 0, overrideAccess: true });
  return (
    <>
      <div className="enter"><Link href="/panel/support" className="link-arrow" style={{ fontSize: 14, color: 'var(--muted)' }}>← Support</Link></div>
      <PageHead title="Open a ticket" lead="Tell us what’s going on. The more detail, the faster we can fix it." />
      <NewTicketForm
        services={docs.map((d) => ({ id: d.id, label: `${d.label} — ${PRODUCT_LABEL[d.product] ?? d.product}` }))}
        categories={TICKET_CATEGORIES.map((c) => ({ value: c.value, label: c.label }))}
        initialService={service ? Number(service) : undefined}
      />
    </>
  );
}
