import { Section } from '@/components/panel/ui';
import { DeleteApp } from '@/components/launchpad/AppControls';
import { loadApp } from '@/lib/launchpad/load';
import s from '@/components/launchpad/portal.module.css';

export default async function AppSettings({ params }: { params: Promise<{ ref: string }> }) {
  const { ref } = await params;
  const { app, canManage } = await loadApp(ref);
  const b = app.build;
  return (
    <>
      <Section title="Build and run">
        <div className={s.facts}>
          <div className={s.fact}><span>Install</span><strong>{b?.installCommand || 'Automatic'}</strong></div>
          <div className={s.fact}><span>Build</span><strong>{b?.buildCommand || 'None'}</strong></div>
          <div className={s.fact}><span>Start</span><strong>{b?.startCommand || (b?.buildPack === 'static' ? 'Static files' : 'Automatic')}</strong></div>
          <div className={s.fact}><span>Root directory</span><strong>{b?.rootDirectory || '/'}</strong></div>
        </div>
        <p className="muted" style={{ fontSize: 13, padding: '0 20px 18px' }}>Editing these settings, variables, domains and networking arrives in the next part of this milestone.</p>
      </Section>
      {canManage && (
        <Section title="Danger zone" className={s.danger}>
          <div style={{ padding: '4px 20px 20px', display: 'flex', flexDirection: 'column', gap: 10 }}>
            <p className="muted" style={{ fontSize: 14 }}>Deleting removes the app, its address, deployments and variables. Databases in the project are kept.</p>
            <DeleteApp appRef={ref} name={app.name} />
          </div>
        </Section>
      )}
    </>
  );
}
