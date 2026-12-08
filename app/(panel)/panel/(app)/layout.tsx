import { Shell } from '@/components/panel/Shell';
import { getPayloadClient, isFreshSession, requirePanel } from '@/lib/panel/session';
import { PasskeyNudge } from '@/components/panel/PasskeyNudge';
import { launchpadVisible } from '@/lib/launchpad/visibility';
import { navCounts } from '@/lib/panel/nav-counts';
import { buildOpen } from '@/lib/build/flags';

/** Everything under /panel (except the auth screens) requires a signed-in customer. */
export default async function PanelAppLayout({ children }: { children: React.ReactNode }) {
  const { customer, organisation, role } = await requirePanel();
  // Just signed up or signed in, and no passkey yet: offer "Sign in next time with Face ID / Touch ID" (once per device)
  const payload = await getPayloadClient();
  const nudge = (await isFreshSession(payload, customer as typeof customer & { _sid?: string }))
    && (await payload.count({ collection: 'passkeys', where: { customer: { equals: customer.id } }, overrideAccess: true })).totalDocs === 0;
  return (
    <Shell customer={{ name: customer.name, email: customer.email }} organisation={{ name: organisation.name }} role={role} launchpad={await launchpadVisible()} build={buildOpen()} counts={await navCounts(organisation.id)}>
      {children}
      {nudge && <PasskeyNudge />}
    </Shell>
  );
}
