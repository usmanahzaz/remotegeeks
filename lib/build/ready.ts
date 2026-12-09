import 'server-only';
import { getCustomer, getPayloadClient, requirePanel } from '@/lib/panel/session';
import { creditBalance } from './credits';
import { buildEntitlements } from './plans';

/**
 * Who may use the AI before a project exists: a signed-in account with a Geekie plan (or messages left, such as
 * staging test messages). Everyone else gets the free outline made without AI (standinPlan) and is sent to sign up
 * and choose a plan; nothing they do costs us AI money.
 */
export async function buildAccess(): Promise<{ signedIn: boolean; ready: boolean; database: boolean; organisationId: number | null }> {
  const customer = await getCustomer();
  if (!customer) return { signedIn: false, ready: false, database: false, organisationId: null };
  // requirePanel redirects when the account isn't set up; here that just means "not ready"
  const org = await requirePanel().then((p) => p.organisation.id, () => null);
  if (!org) return { signedIn: true, ready: false, database: false, organisationId: null };
  const payload = await getPayloadClient();
  const [ent, balance] = await Promise.all([buildEntitlements(payload, org), creditBalance(payload, org)]);
  return { signedIn: true, ready: ent.state !== 'none' || balance > 0, database: ent.database, organisationId: org };
}
