import Link from 'next/link';
import { EmailCheckout } from '@/components/email/EmailCheckout';
import { Notice } from '@/components/panel/forms';
import { PageHead } from '@/components/panel/ui';
import { countryOptions } from '@/lib/domains/countries';
import { getPayloadClient, requirePanel } from '@/lib/panel/session';
import { getEmailPlanPrices } from '@/lib/pricing/catalog';
import type { Contact } from '@/lib/suppliers/types';

export const metadata = { title: 'New Premium Email' };

export default async function NewEmailPage({ searchParams }: { searchParams: Promise<{ plan?: string; interval?: string; domain?: string; cancelled?: string }> }) {
  const sp = await searchParams;
  const { customer, organisation, role } = await requirePanel();
  if (!(role === 'owner' || role === 'billing')) return (<><PageHead title="Premium Email" /><Notice tone="info">Only owners and billing members of {organisation.name} can place orders.</Notice></>);
  const plans = await getEmailPlanPrices();
  if (!plans.length) return (<><PageHead title="Premium Email" /><Notice tone="info">Premium Email plans open shortly.</Notice><Link href="/panel/email" className="btn btn--light btn--sm">Back</Link></>);

  const payload = await getPayloadClient();
  const [{ docs: domains }, { docs: emails }, { docs: lastItems }] = await Promise.all([
    payload.find({ collection: 'domains', where: { organisation: { equals: organisation.id }, status: { equals: 'active' } }, sort: 'name', limit: 200, depth: 0, overrideAccess: true }),
    payload.find({ collection: 'services', where: { organisation: { equals: organisation.id }, product: { equals: 'email' }, status: { not_equals: 'cancelled' } }, limit: 200, depth: 0, overrideAccess: true }),
    payload.find({ collection: 'order-items', where: { organisation: { equals: organisation.id } }, sort: '-createdAt', limit: 5, depth: 0, overrideAccess: true }),
  ]);
  const taken = new Set(emails.map((e) => e.domain));
  const last = lastItems.map((i) => (i.details as { contact?: Contact } | null)?.contact).find(Boolean);
  const a = organisation.billingAddress ?? {};

  return (
    <>
      <PageHead title="Set up Premium Email" lead="Professional email on your own domain, ready in minutes." />
      {sp.cancelled && <Notice tone="info">Payment was cancelled — nothing was charged.</Notice>}
      <EmailCheckout
        plans={plans}
        initialPlan={sp.plan}
        initialInterval={sp.interval}
        domains={domains.filter((d) => !taken.has(d.name)).map((d) => d.name)}
        initialDomain={sp.domain}
        needsContact={!organisation.supplier?.customerId}
        contact={last ?? { name: customer.name, email: customer.email, address1: a.line1 ?? '', city: a.city ?? '', country: a.country ?? '', zipcode: a.postalCode ?? '' }}
        countries={countryOptions()}
      />
    </>
  );
}
