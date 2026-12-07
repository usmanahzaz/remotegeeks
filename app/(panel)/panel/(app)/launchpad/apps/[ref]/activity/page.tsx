import { EmptyState, Section } from '@/components/panel/ui';
import { ago } from '@/components/launchpad/bits';
import { getPayloadClient } from '@/lib/panel/session';
import { loadApp } from '@/lib/launchpad/load';
import s from '@/components/launchpad/portal.module.css';

const LABEL: Record<string, string> = {
  app_created: 'Created the app', deploy_started: 'Started a deployment', rollback_started: 'Rolled back', deploy_cancelled: 'Cancelled a deployment',
  app_start: 'Started the app', app_stop: 'Stopped the app', app_restart: 'Restarted the app', app_deleted: 'Deleted the app',
  env_changed: 'Changed variables', env_revealed: 'Viewed a variable value', settings_changed: 'Changed settings',
  domain_added: 'Added a domain', domain_removed: 'Removed a domain', domain_verified: 'Domain connected', domain_dns_configured: 'Set up DNS records',
  database_linked: 'Connected a database', database_unlinked: 'Disconnected a database', ai_action_applied: 'Applied an assistant suggestion',
};
const VIA: Record<string, string> = { ai: 'via the assistant', api: 'via an API token', push: 'git push', system: 'Launchpad' };

/** What happened to this app, and who or what did it (including every assistant action). */
export default async function AppActivity({ params }: { params: Promise<{ ref: string }> }) {
  const { ref } = await params;
  const { app } = await loadApp(ref);
  const payload = await getPayloadClient();
  // Only this app's own history: rows naming the same address before it was created belong to an earlier app
  const where = { and: [{ createdAt: { greater_than_equal: new Date(new Date(app.createdAt).getTime() - 60_000).toISOString() } }, { or: [{ and: [{ entity: { equals: 'launchpad-apps' } }, { entityId: { equals: String(app.id) } }] }, { 'meta.app': { equals: app.ref } }] }] };
  const { docs } = await payload.find({ collection: 'audit-log', where: where as never, sort: '-createdAt', limit: 60, depth: 0, overrideAccess: true })
    .catch(() => payload.find({ collection: 'audit-log', where: { and: [{ entity: { equals: 'launchpad-apps' } }, { entityId: { equals: String(app.id) } }] }, sort: '-createdAt', limit: 60, depth: 0, overrideAccess: true }));
  const rows = docs.filter((d) => d.action.startsWith('launchpad.'));
  return (
    <Section title="Activity">
      {rows.length === 0 ? <EmptyState icon="file" title="No activity yet" text="Deployments, setting changes and assistant actions appear here." /> : (
        <div>
          {rows.map((d) => {
            const key = d.action.replace('launchpad.', '');
            const meta = (d.meta ?? {}) as { via?: string; summary?: string; key?: string; host?: string; set?: string[]; removed?: string[] };
            const detail = meta.summary ?? meta.host ?? (meta.set?.length || meta.removed?.length ? [...(meta.set ?? []), ...(meta.removed ?? []).map((k) => `−${k}`)].join(', ') : meta.key);
            const via = key === 'ai_action_applied' ? 'via the assistant' : VIA[meta.via ?? ''] ?? (d.actorType === 'customer' ? 'by your team' : d.actorType === 'staff' ? 'by RemoteGeeks support' : 'Launchpad');
            return (
              <div key={d.id} className={s.depRow} style={{ gridTemplateColumns: 'minmax(0, 1fr) auto' }}>
                <span className={s.depMain}><strong style={{ fontSize: 14, fontWeight: 600 }}>{LABEL[key] ?? key.replace(/_/g, ' ')}</strong><small>{[detail, via].filter(Boolean).join(' · ')}</small></span>
                <span className={s.depMeta}>{ago(d.createdAt)}</span>
              </div>
            );
          })}
        </div>
      )}
    </Section>
  );
}
