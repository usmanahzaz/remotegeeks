import type { ReactNode } from 'react';
import Link from 'next/link';
import { Icon } from '@/components/Icon';
import { LpStatus, appMark } from '@/components/launchpad/bits';
import { NavTabs } from '@/components/launchpad/NavTabs';
import { QuickActions } from '@/components/launchpad/AppControls';
import { loadApp } from '@/lib/launchpad/load';
import { providerName } from '@/lib/launchpad/provider';
import s from '@/components/launchpad/portal.module.css';

export async function generateMetadata({ params }: { params: Promise<{ ref: string }> }) {
  const { app } = await loadApp((await params).ref);
  return { title: `${app.name} · Launchpad` };
}

export default async function AppLayout({ children, params }: { children: ReactNode; params: Promise<{ ref: string }> }) {
  const { ref } = await params;
  const { app, canManage } = await loadApp(ref);
  const base = `/panel/launchpad/apps/${ref}`;
  const project = typeof app.project === 'object' ? app.project : null;
  // In preview mode the address is simulated, so it isn't a link
  const live = (app.status === 'live' || !!app.currentDeployment) && providerName() !== 'mock';

  return (
    <>
      <div className={`enter ${s.appHead}`}>
        <div style={{ minWidth: 0 }}>
          <div className={s.appTitle}>
            <span className={s.mark} aria-hidden="true">{appMark(app.name)}</span>
            <div style={{ minWidth: 0 }}>
              <h1>{app.name}</h1>
              <div className={s.appSub}>
                <LpStatus status={app.status} />
                {app.network?.defaultHost && (live
                  ? <a className={s.host} href={`https://${app.network.defaultHost}`} target="_blank" rel="noreferrer noopener">{app.network.defaultHost} <Icon name="arrow" size={12} /></a>
                  : <span style={{ fontFamily: 'var(--font-mono)' }}>{app.network.defaultHost}</span>)}
                {project && <Link href="/panel/launchpad">{project.name}</Link>}
              </div>
            </div>
          </div>
        </div>
        <QuickActions appRef={ref} status={app.status} hasLive={!!app.currentDeployment} canManage={canManage} />
      </div>
      <NavTabs
        label="App sections"
        tabs={[
          { href: base, label: 'Overview', exact: true },
          { href: `${base}/deployments`, label: 'Deployments' },
          { href: `${base}/logs`, label: 'Logs' },
          { href: `${base}/metrics`, label: 'Metrics' },
          { href: `${base}/variables`, label: 'Variables' },
          { href: `${base}/domains`, label: 'Domains' },
          { href: `${base}/databases`, label: 'Databases' },
          { href: `${base}/networking`, label: 'Networking' },
          { href: `${base}/settings`, label: 'Settings' },
          { href: `${base}/usage`, label: 'Usage' },
        ]}
      />
      {children}
    </>
  );
}
