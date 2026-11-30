import { Section } from '@/components/panel/ui';
import { SettingsForm } from '@/components/launchpad/SettingsForms';
import { RedeployBanner } from '@/components/launchpad/DomainsPanel';
import { loadApp } from '@/lib/launchpad/load';
import { needsRedeploy } from '@/lib/launchpad/manage';
import s from '@/components/launchpad/portal.module.css';

export default async function AppNetworking({ params }: { params: Promise<{ ref: string }> }) {
  const { ref } = await params;
  const { app, canManage } = await loadApp(ref);
  const pending = await needsRedeploy(app);
  const port = app.network?.port ?? 3000;
  return (
    <>
      {pending && canManage && <RedeployBanner appRef={ref} />}
      <Section title="Port and health check">
        <SettingsForm
          appRef={ref}
          canManage={canManage}
          initial={{ port, healthCheckPath: app.network?.healthCheckPath ?? '/' }}
          fields={[
            { key: 'port', label: 'Port', type: 'number', hint: 'The port your app listens on. We also set the PORT variable to this.' },
            { key: 'healthCheckPath', label: 'Health check path', placeholder: '/', hint: 'Must answer with a 2xx status once the app is ready, e.g. /health.' },
          ]}
        />
      </Section>
      <Section title="Addresses" delay={60}>
        <div className={s.facts}>
          <div className={s.fact}><span>Public</span><strong className={s.host}>https://{app.network?.defaultHost}</strong></div>
          <div className={s.fact}><span>Private (other apps in this project)</span><strong className={s.host}>http://{app.ref}:{port}</strong></div>
        </div>
        <p className="muted" style={{ fontSize: 13, padding: '0 20px 18px' }}>Apps in the same project can reach each other on the private address without going over the internet. Add your own domains under Domains.</p>
      </Section>
    </>
  );
}
