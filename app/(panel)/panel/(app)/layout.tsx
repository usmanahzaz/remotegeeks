import { Shell } from '@/components/panel/Shell';
import { requirePanel } from '@/lib/panel/session';

/** Everything under /panel (except the auth screens) requires a signed-in customer. */
export default async function PanelAppLayout({ children }: { children: React.ReactNode }) {
  const { customer, organisation, role } = await requirePanel();
  return (
    <Shell customer={{ name: customer.name, email: customer.email }} organisation={{ name: organisation.name }} role={role}>
      {children}
    </Shell>
  );
}
