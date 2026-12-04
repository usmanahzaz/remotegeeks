import { PageHead } from '@/components/panel/ui';
import { AccountAssistant } from '@/components/launchpad/AccountAssistant';
import type { ChatMessage } from '@/components/launchpad/AssistantPanel';
import { getPayloadClient, requirePanel } from '@/lib/panel/session';
import { getEntitlements } from '@/lib/launchpad/entitlements';
import { aiUsage } from '@/lib/launchpad/ai-actions';
import { aiConfigured } from '@/lib/launchpad/ai/assistant';
import type { Proposal } from '@/lib/launchpad/ai/tools';

export const metadata = { title: 'Assistant · Launchpad' };

export default async function AssistantPage() {
  const { customer, organisation, role } = await requirePanel();
  const payload = await getPayloadClient();
  const [chat, used, ent] = await Promise.all([
    payload.find({ collection: 'launchpad-ai-messages', where: { and: [{ organisation: { equals: organisation.id } }, { thread: { equals: 'account' } }] }, sort: '-createdAt', limit: 40, depth: 0, user: customer, overrideAccess: false }),
    aiUsage(organisation.id),
    getEntitlements(organisation.id),
  ]);
  const messages: ChatMessage[] = chat.docs.reverse().map((m) => ({ id: m.id, role: m.role, text: m.text, proposals: (m.proposals as Proposal[] | null) ?? [], at: m.createdAt }));
  return (
    <>
      <PageHead title="Assistant" lead="Questions about your apps, deployments, domains, databases, backups and plan, answered from your account." />
      <AccountAssistant messages={messages} canManage={role === 'owner' || role === 'developer'} usage={{ used, max: ent.aiRequestsPerMonth }} offline={!aiConfigured()} />
    </>
  );
}
