import { Section } from '@/components/panel/ui';
import { RuntimeLogs } from '@/components/launchpad/RuntimeLogs';
import { loadApp } from '@/lib/launchpad/load';

export default async function AppLogs({ params }: { params: Promise<{ ref: string }> }) {
  const { ref } = await params;
  const { app } = await loadApp(ref);
  return (
    <Section title="Runtime logs" more={{ href: `/panel/launchpad/apps/${ref}/deployments`, label: 'Build logs' }}>
      <RuntimeLogs appRef={ref} appName={app.ref} />
    </Section>
  );
}
