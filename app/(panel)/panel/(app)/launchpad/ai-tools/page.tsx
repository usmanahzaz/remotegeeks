import { Icon } from '@/components/Icon';
import { PageHead } from '@/components/panel/ui';
import { AiTools } from '@/components/launchpad/AiTools';
import { ago } from '@/components/launchpad/bits';
import { getPayloadClient, requirePanel } from '@/lib/panel/session';
import { currentOrigin } from '@/lib/panel/url';
import p from '@/components/panel/panel.module.css';

export const metadata = { title: 'Connect your AI tool · Launchpad' };

export default async function AiToolsPage() {
  const { customer, organisation, role } = await requirePanel();
  const payload = await getPayloadClient();
  const { docs } = await payload.find({ collection: 'launchpad-api-tokens', where: { organisation: { equals: organisation.id } }, sort: '-createdAt', limit: 50, depth: 0, user: customer, overrideAccess: false });
  const origin = await currentOrigin();
  return (
    <>
      <PageHead title="Connect your AI tool" lead="Deploy and manage your apps from Claude Code, Cursor, ChatGPT or any tool that can call an API." />
      <div className={`${p.notice} ${p.noticeInfo}`}><Icon name="sparkle" size={16} /><span>Your AI tool can now deploy, read logs, set variables and add domains through Launchpad’s <strong>MCP server</strong> and <strong>REST API</strong>. Every action is checked against the token’s permissions and recorded in each app’s Activity. Auto-deploy on git push works with any tool that commits to GitHub.</span></div>
      <AiTools
        canManage={role === 'owner' || role === 'developer'}
        mcpUrl={`${origin}/api/launchpad/mcp`}
        apiUrl={`${origin}/api/launchpad/v1`}
        tokens={docs.map((t) => ({ id: t.id, name: t.name, prefix: t.prefix, scopes: (t.scopes ?? []) as string[], expires: t.expiresAt ? new Date(t.expiresAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : 'never', lastUsed: t.lastUsedAt ? ago(t.lastUsedAt) : 'never', revoked: !!t.revokedAt }))}
      />
    </>
  );
}
