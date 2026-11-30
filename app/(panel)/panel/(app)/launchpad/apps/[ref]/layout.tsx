import type { ReactNode } from 'react';
import Link from 'next/link';
import { Icon } from '@/components/Icon';
import { LpStatus, appMark } from '@/components/launchpad/bits';
import { NavTabs } from '@/components/launchpad/NavTabs';
import { QuickActions } from '@/components/launchpad/AppControls';
import { loadApp } from '@/lib/launchpad/load';
import { providerName } from '@/lib/launchpad/provider';
import { AssistantPanel, type ChatMessage } from '@/components/launchpad/AssistantPanel';
import { getPayloadClient } from '@/lib/panel/session';
import { getEntitlements } from '@/lib/launchpad/entitlements';
import { aiUsage } from '@/lib/launchpad/ai-actions';
import { aiConfigured } from '@/lib/launchpad/ai/assistant';
import type { Proposal } from '@/lib/launchpad/ai/tools';
import s from '@/components/launchpad/portal.module.css';

export async function generateMetadata({ params }: { params: Promise<{ ref: string }> }) {
  const { app } = await loadApp((await params).ref);
  return { title: `${app.name} · Launchpad` };
}

export default async function AppLayout({ children, params }: { children: ReactNode; params: Promise<{ ref: string }> }) {
  const { ref } = await params;
  const { app, canManage, organisation, customer } = await loadApp(ref);
  const payload = await getPayloadClient();
  const [chat, used, ent] = await Promise.all([
    payload.find({ collection: 'launchpad-ai-messages', where: { app: { equals: app.id } }, sort: '-createdAt', limit: 40, depth: 0, user: customer, overrideAccess: false }),
    aiUsage(organisation.id),
    getEntitlements(organisation.id),
  ]);
  const messages: ChatMessage[] = chat.docs.reverse().map((m) => ({ id: m.id, role: m.role, text: m.text, proposals: (m.proposals as Proposal[] | null) ?? [], at: m.createdAt }));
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
      {app.status === 'suspended' && (
        <div role="alert" style={{ padding: '12px 14px', borderRadius: 10, background: '#f3e8f7', color: '#5e2c70', fontSize: 14 }}>
          <strong>This app is suspended.</strong> {app.suspendedReason ?? 'It has been stopped by RemoteGeeks.'} Your code, settings and data are kept. <a href="/panel/support" className="link-inline">Contact support</a> if you think this is a mistake.
        </div>
      )}
      <AssistantPanel appRef={ref} appName={app.name} messages={messages} canManage={canManage} usage={{ used, max: ent.aiRequestsPerMonth }} offline={!aiConfigured()}>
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
          { href: `${base}/activity`, label: 'Activity' },
        ]}
      />
      {children}
      </AssistantPanel>
    </>
  );
}
