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
import { Board } from '@/components/launchpad/Board';
import { PanelKeys } from '@/components/launchpad/PanelKeys';
import { loadBoard } from '@/lib/launchpad/board';
import { templateAdminLink } from '@/lib/launchpad/template-deploy';
import s from '@/components/launchpad/portal.module.css';
import b from '@/components/launchpad/board.module.css';

export async function generateMetadata({ params }: { params: Promise<{ ref: string }> }) {
  const { app } = await loadApp((await params).ref);
  return { title: `${app.name} · Launchpad` };
}

export default async function AppLayout({ children, params }: { children: ReactNode; params: Promise<{ ref: string }> }) {
  const { ref } = await params;
  const { app, canManage, organisation, customer } = await loadApp(ref);
  const payload = await getPayloadClient();
  const [board, chat, used, ent] = await Promise.all([
    loadBoard(organisation.id, customer),
    payload.find({ collection: 'launchpad-ai-messages', where: { app: { equals: app.id } }, sort: '-createdAt', limit: 40, depth: 0, user: customer, overrideAccess: false }),
    aiUsage(organisation.id),
    getEntitlements(organisation.id),
  ]);
  const messages: ChatMessage[] = chat.docs.reverse().map((m) => ({ id: m.id, role: m.role, text: m.text, proposals: (m.proposals as Proposal[] | null) ?? [], at: m.createdAt }));
  const base = `/panel/launchpad/apps/${ref}`;
  const project = typeof app.project === 'object' ? app.project : null;
  // In preview mode the address is simulated, so it isn't a link
  const live = (app.status === 'live' || !!app.currentDeployment) && providerName() !== 'mock';

  const host = app.network?.defaultHost;
  // Ready-made apps (WordPress, …): the owner's way into the app's own admin, which also unlocks its first-time setup
  const admin = canManage && live ? await templateAdminLink(app) : null;
  return (
    <>
      {/* The board stays where it was; this app's panel opens beside it */}
      <Board projects={board.projects} activeRef={ref} />
      <aside className={b.panel} aria-label={`${app.name} details`}>
        <PanelKeys closeHref="/panel/launchpad" />
        <div className={b.panelBar}>
          <Link href="/panel/launchpad"><Icon name="layers" size={14} />{project?.name ?? 'Launchpad'}</Link>
          <Link href="/panel/launchpad" className={b.close} aria-label="Close and go back to the board"><Icon name="close" size={16} /></Link>
        </div>
        <div className={s.appHead}>
          <div style={{ minWidth: 0 }}>
            <div className={s.appTitle}>
              <span className={s.mark} aria-hidden="true">{appMark(app.name)}</span>
              <div style={{ minWidth: 0 }}>
                <h1>{app.name}</h1>
                <div className={s.appSub}>
                  <LpStatus status={app.status} />
                  {app.source?.repo && <span className={b.src}><Icon name="branch" size={12} />{app.source.repo} · {app.source.branch}</span>}
                  {app.source?.kind === 'upload' && <span className={b.src}><Icon name="file" size={12} />Uploaded files</span>}
                  {app.source?.kind === 'template' && <span className={b.src}><Icon name="layout" size={12} />RemoteGeeks template</span>}
                </div>
              </div>
            </div>
          </div>
          <QuickActions appRef={ref} status={app.status} hasLive={!!app.currentDeployment} canManage={canManage} />
        </div>
        {host && (
          <div className={b.address}>
            <span>
              <small>{live ? 'Your app’s address' : 'Your app’s address (works once the first deployment is live)'}</small>
              {live ? <a className={b.url} href={`https://${host}`} target="_blank" rel="noreferrer noopener">{host}</a> : <span className={b.url}>{host}</span>}
            </span>
            {live && <a className="btn btn--light btn--sm" href={`https://${host}`} target="_blank" rel="noreferrer noopener">Open <Icon name="arrow" size={13} /></a>}
            {admin && <a className="btn btn--dark btn--sm" href={admin.href} target="_blank" rel="noreferrer noopener">{admin.label} <Icon name="arrow" size={13} /></a>}
            <Link href={`${base}/domains`} className="btn btn--light btn--sm"><Icon name="globe" size={14} /> {ent.customDomains ? 'Use your own domain' : 'Custom domains'}</Link>
          </div>
        )}
        {app.status === 'suspended' && (
          <div role="alert" style={{ padding: '12px 14px', borderRadius: 10, background: '#f3e8f7', color: '#5e2c70', fontSize: 14 }}>
            <strong>This app is suspended.</strong> {app.suspendedReason ?? 'It has been stopped by RemoteGeeks.'} Your code, settings and data are kept. <a href="/panel/support" className="link-inline">Contact support</a> if you think this is a mistake.
          </div>
        )}
        <AssistantPanel floating appRef={ref} appName={app.name} messages={messages} canManage={canManage} usage={{ used, max: ent.aiRequestsPerMonth }} offline={!aiConfigured()}>
          <NavTabs
            label="App sections"
            tabs={[
              { href: base, label: 'Overview', exact: true },
              { href: `${base}/deployments`, label: 'Deployments' },
              { href: `${base}/variables`, label: 'Variables' },
              { href: `${base}/domains`, label: 'Domains' },
              { href: `${base}/logs`, label: 'Logs' },
              { href: `${base}/metrics`, label: 'Metrics' },
              { href: `${base}/databases`, label: 'Databases' },
              { href: `${base}/backups`, label: 'Backups' },
              { href: `${base}/settings`, label: 'Settings' },
              { href: `${base}/networking`, label: 'Networking' },
              { href: `${base}/usage`, label: 'Usage' },
              { href: `${base}/activity`, label: 'Activity' },
            ]}
          />
          {children}
        </AssistantPanel>
      </aside>
    </>
  );
}
