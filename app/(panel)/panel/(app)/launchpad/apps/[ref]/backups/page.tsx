import { Section } from '@/components/panel/ui';
import { AutoRefresh } from '@/components/panel/AutoRefresh';
import { BackupsPanel, type BackupView, type RestoreView } from '@/components/launchpad/BackupsPanel';
import { loadApp } from '@/lib/launchpad/load';
import { getEntitlements } from '@/lib/launchpad/entitlements';
import { backupsFor } from '@/lib/launchpad/backups';
import { ago } from '@/components/launchpad/bits';
import s from '@/components/launchpad/portal.module.css';

export const metadata = { title: 'Backups · Launchpad' };

export default async function AppBackups({ params }: { params: Promise<{ ref: string }> }) {
  const { ref } = await params;
  const { app, canManage, organisation } = await loadApp(ref);
  const [ent, { backups, lastJob, agentRunning }] = await Promise.all([getEntitlements(organisation.id), backupsFor(app)]);
  const views: BackupView[] = backups.map((b) => ({ id: b.id, takenAt: b.takenAt, kind: (b.kind ?? 'scheduled') as BackupView['kind'], sizeBytes: b.sizeBytes ?? 0, files: !!b.files, databases: b.databases ?? 0 }));
  const restore: RestoreView | null = lastJob ? { status: (lastJob.status ?? 'queued') as RestoreView['status'], takenAt: lastJob.takenAt ?? null, finishedAt: lastJob.finishedAt ?? null, error: lastJob.error ?? null } : null;
  const busy = restore?.status === 'queued' || restore?.status === 'running';
  const schedule = ent.backupEveryHours >= 24 ? 'Every day' : `Every ${ent.backupEveryHours} hours`;
  const latest = views[0];

  return (
    <>
      <AutoRefresh active={busy} every={4000} />
      <Section title="Backups">
        <div className={s.panelBody}>
          {ent.backupDays > 0 ? (
            <>
              <div className={s.backupFacts}>
                <span>Schedule <strong>{schedule}</strong></span>
                <span>Kept for <strong>{ent.backupDays} days</strong></span>
                <span>Latest <strong>{latest ? ago(latest.takenAt) : 'none yet'}</strong></span>
              </div>
              <p className="muted" style={{ fontSize: 14, lineHeight: 1.55 }}>
                We copy this app’s saved files (its <code>/data</code> folder) and the databases connected to it, encrypted, to storage separate from the server it runs on. Your code isn’t included: it is rebuilt from {app.source?.kind === 'github' ? 'GitHub' : app.source?.kind === 'upload' ? 'your uploaded files' : 'its template'} on every deploy.
              </p>
            </>
          ) : (
            <p className="muted" style={{ fontSize: 14 }}>Your plan doesn’t include backups right now. {ent.state === 'suspended' ? 'Resolve the billing issue and they start again; backups made before are kept.' : ''}</p>
          )}
          {views.length === 0 && ent.backupDays > 0 && (
            <p style={{ fontSize: 14 }}>{agentRunning ? 'The first backup is made within a day. If the app keeps no files and has no database, there is nothing to back up and none will appear.' : 'Backups start within a day of the app going live.'}</p>
          )}
        </div>
        {views.length > 0 && <BackupsPanel appRef={ref} backups={views} restore={restore} canManage={canManage} />}
        {views.length === 0 && restore && <BackupsPanel appRef={ref} backups={[]} restore={restore} canManage={canManage} />}
      </Section>
    </>
  );
}
