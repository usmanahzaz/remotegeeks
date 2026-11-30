import { Section } from '@/components/panel/ui';
import { DatabasesPanel, type DbView } from '@/components/launchpad/DatabasesPanel';
import { getPayloadClient } from '@/lib/panel/session';
import { loadApp } from '@/lib/launchpad/load';
import { getEntitlements } from '@/lib/launchpad/entitlements';

const idOf = (v: unknown) => (typeof v === 'object' && v ? (v as { id: number }).id : (v as number));

export default async function AppDatabases({ params }: { params: Promise<{ ref: string }> }) {
  const { ref } = await params;
  const { app, customer, canManage, organisation } = await loadApp(ref);
  const payload = await getPayloadClient();
  const [dbs, total, ent] = await Promise.all([
    payload.find({ collection: 'launchpad-databases', where: { project: { equals: idOf(app.project) } }, sort: 'name', limit: 50, depth: 0, user: customer, overrideAccess: false }),
    payload.count({ collection: 'launchpad-databases', where: { organisation: { equals: organisation.id } }, user: customer, overrideAccess: false }),
    getEntitlements(organisation.id),
  ]);
  const views: DbView[] = dbs.docs.map((d) => ({
    id: d.id, name: d.name, engine: d.engine, status: d.status ?? 'creating',
    linked: (d.linkedApps ?? []).map(idOf).includes(app.id),
    envKey: d.engine === 'redis' ? 'REDIS_URL' : 'DATABASE_URL',
  }));
  const project = typeof app.project === 'object' ? app.project.name : 'this project';
  return (
    <Section title={`Databases in ${project}`}>
      <DatabasesPanel appRef={ref} dbs={views} canManage={canManage} canCreate={total.totalDocs < ent.maxDatabases} limitText={`${total.totalDocs} of ${ent.maxDatabases} database${ent.maxDatabases === 1 ? '' : 's'} on your ${ent.plan} allowance`} />
    </Section>
  );
}
