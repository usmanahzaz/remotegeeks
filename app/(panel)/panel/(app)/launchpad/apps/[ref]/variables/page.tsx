import { Section } from '@/components/panel/ui';
import { Variables } from '@/components/launchpad/Variables';
import { RedeployBanner } from '@/components/launchpad/DomainsPanel';
import { loadApp } from '@/lib/launchpad/load';
import { listEnv, needsRedeploy } from '@/lib/launchpad/manage';

export default async function AppVariables({ params }: { params: Promise<{ ref: string }> }) {
  const { ref } = await params;
  const { app, canManage } = await loadApp(ref);
  const [rows, pending] = await Promise.all([listEnv(app.id), needsRedeploy(app)]);
  return (
    <>
      {pending && canManage && <RedeployBanner appRef={ref} />}
      <Section title="Environment variables">
        <Variables appRef={ref} rows={rows.map(({ id, key, isBuildTime, source }) => ({ id, key, isBuildTime, source }))} canManage={canManage} />
        <p className="muted" style={{ fontSize: 13, padding: '0 22px 20px' }}>Values are encrypted and never shown to the AI assistant. <code>PORT</code> is set for you from Networking, and your app can also read <code>LAUNCHPAD_URL</code> (its address), <code>LAUNCHPAD_HOST</code> and <code>LAUNCHPAD_BRANCH</code>. Save files your app must keep in <code>/data</code>: it survives deploys and counts towards your plan’s disk space. Anything written elsewhere is temporary (up to 1 GB) and cleared on each deploy.</p>
      </Section>
    </>
  );
}
