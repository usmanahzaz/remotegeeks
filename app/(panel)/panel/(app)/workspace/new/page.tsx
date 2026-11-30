import Link from 'next/link';
import { EmailCheckout } from '@/components/email/EmailCheckout';
import { Notice } from '@/components/panel/forms';
import { PageHead } from '@/components/panel/ui';
import { countryOptions } from '@/lib/domains/countries';
import { getPayloadClient, requirePanel } from '@/lib/panel/session';
import { getWorkspacePlanPrices } from '@/lib/pricing/catalog';
import type { Contact } from '@/lib/suppliers/types';

export const metadata = { title: 'New Google Workspace' };

/** Google Workspace order — the same checkout form, order engine and Stripe billing as Premium Email. */
export default async function NewWorkspacePage({ searchParams }: { searchParams: Promise<{ plan?: string; interval?: string; seats?: string; domain?: string; cancelled?: string }> }) {
  const sp = await searchParams;
  const { customer, organisation, role } = await requirePanel();
  if (!(role === 'owner' || role === 'billing')) return (<><PageHead title="Google Workspace" /><Notice tone="info">Only owners and billing members of {organisation.name} can place orders.</Notice></>);
  const plans = (await getWorkspacePlanPrices()).filter((p) => !p.contactSales);
  if (!plans.length) return (<><PageHead title="Google Workspace" /><Notice tone="info">Google Workspace plans open shortly.</Notice><Link href="/panel/workspace" className="btn btn--light btn--sm">Back</Link></>);

  const payload = await getPayloadClient();
  const [{ docs: domains }, { docs: existing }, { docs: lastItems }] = await Promise.all([
    payload.find({ collection: 'domains', where: { organisation: { equals: organisation.id }, status: { equals: 'active' } }, sort: 'name', limit: 200, depth: 0, overrideAccess: true }),
    payload.find({ collection: 'services', where: { organisation: { equals: organisation.id }, product: { equals: 'workspace' }, status: { not_equals: 'cancelled' } }, limit: 200, depth: 0, overrideAccess: true }),
    payload.find({ collection: 'order-items', where: { organisation: { equals: organisation.id } }, sort: '-createdAt', limit: 5, depth: 0, overrideAccess: true }),
  ]);
  const taken = new Set(existing.map((e) => e.domain));
  const last = lastItems.map((i) => (i.details as { contact?: Contact } | null)?.contact).find(Boolean);
  const a = organisation.billingAddress ?? {};
  const [first, ...rest] = (customer.name ?? '').split(' ');
  const seats = Number(sp.seats);

  return (
    <>
      <PageHead title="Set up Google Workspace" lead="Gmail on your own domain with Drive, Meet, Docs and Gemini." />
      {sp.cancelled && <Notice tone="info">Payment was cancelled — nothing was charged.</Notice>}
      <EmailCheckout
        product="workspace"
        plans={plans}
        initialPlan={sp.plan}
        initialInterval={sp.interval}
        initialSeats={Number.isFinite(seats) && seats > 0 ? Math.min(300, Math.floor(seats)) : undefined}
        domains={domains.filter((d) => !taken.has(d.name)).map((d) => d.name)}
        initialDomain={sp.domain}
        needsContact={!organisation.supplier?.customerId}
        contact={last ?? { name: customer.name, email: customer.email, address1: a.line1 ?? '', city: a.city ?? '', country: a.country ?? '', zipcode: a.postalCode ?? '' }}
        countries={countryOptions()}
        adminName={{ first: first ?? '', last: rest.join(' '), email: customer.email }}
      />
    </>
  );
}
