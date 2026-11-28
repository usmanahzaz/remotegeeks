import { CheckoutForm } from '@/components/domains/CheckoutForm';
import { Notice } from '@/components/panel/forms';
import { PageHead } from '@/components/panel/ui';
import { countryOptions } from '@/lib/domains/countries';
import { getPayloadClient, requirePanel } from '@/lib/panel/session';
import type { Contact } from '@/lib/suppliers/types';

export const metadata = { title: 'Checkout' };

export default async function DomainCheckoutPage({ searchParams }: { searchParams: Promise<{ cancelled?: string }> }) {
  const { cancelled } = await searchParams;
  const { customer, organisation, role } = await requirePanel();
  if (!(role === 'owner' || role === 'billing')) {
    return (<><PageHead title="Checkout" /><Notice tone="info">Only owners and billing members of {organisation.name} can place orders.</Notice></>);
  }
  // Prefill: the contact used on this account's last domain order, else the account details
  const payload = await getPayloadClient();
  const { docs } = await payload.find({ collection: 'order-items', where: { organisation: { equals: organisation.id }, kind: { in: ['domain_register', 'domain_transfer'] } }, sort: '-createdAt', limit: 1, depth: 0, overrideAccess: true });
  const last = (docs[0]?.details as { contact?: Contact } | undefined)?.contact;
  const a = organisation.billingAddress ?? {};
  const contact: Partial<Contact> = last ?? { name: customer.name, email: customer.email, company: organisation.name.endsWith("'s account") ? '' : organisation.name, address1: a.line1 ?? '', city: a.city ?? '', country: a.country ?? '', zipcode: a.postalCode ?? '' };
  const settings = await payload.findGlobal({ slug: 'supplier-settings', overrideAccess: true });

  return (
    <>
      <PageHead title="Checkout" lead="Review your domains, tell us who owns them, and pay securely." />
      {cancelled && <Notice tone="info">Payment was cancelled — nothing was charged. Your cart is still here.</Notice>}
      <CheckoutForm contact={contact} countries={countryOptions()} hasDefaultDns={(settings.defaultNameservers ?? []).length >= 2} />
    </>
  );
}
