import { Section } from '@/components/panel/ui';
import { DeleteApp } from '@/components/launchpad/AppControls';
import { SettingsForm } from '@/components/launchpad/SettingsForms';
import { RedeployBanner } from '@/components/launchpad/DomainsPanel';
import { loadApp } from '@/lib/launchpad/load';
import { needsRedeploy } from '@/lib/launchpad/manage';
import { getEntitlements } from '@/lib/launchpad/entitlements';
import { getGithub } from '@/lib/launchpad/github';
import { getPayloadClient } from '@/lib/panel/session';
import s from '@/components/launchpad/portal.module.css';

const idOf = (v: unknown) => (typeof v === 'object' && v ? (v as { id: number }).id : (v as number));

export default async function AppSettings({ params }: { params: Promise<{ ref: string }> }) {
  const { ref } = await params;
  const { app, canManage, organisation } = await loadApp(ref);
  const [pending, ent] = await Promise.all([needsRedeploy(app), getEntitlements(organisation.id)]);
  const b = app.build;
  let branches: string[] = [app.source?.branch ?? 'main'];
  if (app.source?.installation && app.source.repo) {
    const payload = await getPayloadClient();
    const inst = await payload.findByID({ collection: 'launchpad-github-installations', id: idOf(app.source.installation), depth: 0, overrideAccess: true }).catch(() => null);
    if (inst) branches = await getGithub().listBranches(inst.installationId, app.source.repo).catch(() => branches);
  }
  const docker = b?.buildPack === 'dockerfile';
  const staticSite = b?.buildPack === 'static';
  return (
    <>
      {pending && canManage && <RedeployBanner appRef={ref} />}
      {app.source?.kind === 'template' ? (
        <Section title="Source">
          <p className="muted" style={{ fontSize: 14, padding: '0 20px 18px', lineHeight: 1.55 }}>This is a ready-made app from a RemoteGeeks template. Its content and everything you install in it are kept in the app’s saved folder (and its database, if it has one). <strong>Redeploy</strong> rebuilds it on the current version of the template; your content stays.</p>
        </Section>
      ) : app.source?.kind === 'upload' ? (
        <Section title="Source">
          <p className="muted" style={{ fontSize: 14, padding: '0 20px 18px', lineHeight: 1.55 }}>This app runs files you uploaded, so there is no branch and nothing deploys automatically. To update it, use <strong>Upload new version</strong> on the Overview tab.</p>
        </Section>
      ) : (
      <Section title="Source">
        <SettingsForm
          appRef={ref}
          canManage={canManage}
          initial={{ branch: app.source?.branch ?? 'main', autoDeploy: !!app.autoDeploy, previews: !!app.previews }}
          fields={[
            { key: 'branch', label: `Branch of ${app.source?.repo ?? 'your repository'}`, type: 'select', options: branches },
            { key: 'autoDeploy', label: 'Deploy automatically on every push', type: 'toggle', full: true, hint: 'Any push to this branch (including from your AI tool) starts a new deployment.' },
            { key: 'previews', label: 'Preview deployments for pull requests', type: 'toggle', full: true, disabled: !ent.previewDeploys, hint: ent.previewDeploys ? 'Each pull request gets its own temporary address.' : 'Included on higher plans.' },
          ]}
        />
      </Section>
      )}
      {app.source?.kind !== 'template' && (
      <Section title="Build and run" delay={60}>
        <SettingsForm
          appRef={ref}
          canManage={canManage}
          initial={docker ? { rootDirectory: b?.rootDirectory ?? '/', dockerfilePath: b?.dockerfilePath ?? '/Dockerfile' } : { installCommand: b?.installCommand ?? '', buildCommand: b?.buildCommand ?? '', ...(staticSite ? { publishDirectory: b?.publishDirectory ?? '' } : { startCommand: b?.startCommand ?? '' }), rootDirectory: b?.rootDirectory ?? '/' }}
          fields={docker ? [
            { key: 'rootDirectory', label: 'Root directory', placeholder: '/' },
            { key: 'dockerfilePath', label: 'Dockerfile path', placeholder: '/Dockerfile' },
          ] : [
            { key: 'installCommand', label: 'Install command', placeholder: 'Automatic' },
            { key: 'buildCommand', label: 'Build command', placeholder: 'None' },
            staticSite ? { key: 'publishDirectory', label: 'Publish directory', placeholder: 'dist' } : { key: 'startCommand', label: 'Start command', placeholder: 'Automatic' },
            { key: 'rootDirectory', label: 'Root directory', placeholder: '/', hint: 'For monorepos: the folder that holds this app.' },
          ]}
          note={`${b?.framework ?? 'App'}${b?.runtimeVersion ? ` · ${b.runtimeVersion}` : ''}${b?.packageManager ? ` · ${b.packageManager}` : ''}`}
        />
      </Section>
      )}
      {canManage && (
        <Section title="Danger zone" className={s.danger} delay={120}>
          <div style={{ padding: '4px 20px 20px', display: 'flex', flexDirection: 'column', gap: 10 }}>
            <p className="muted" style={{ fontSize: 14 }}>Deleting removes the app, its address, deployments, variables and custom domains. {app.source?.kind === 'template' ? 'Its own database, with all the content in it, is deleted too.' : 'Databases in the project are kept.'}</p>
            <DeleteApp appRef={ref} name={app.name} />
          </div>
        </Section>
      )}
    </>
  );
}
