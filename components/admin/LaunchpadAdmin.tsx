import type { Payload } from 'payload';
import { getProvider, providerName } from '@/lib/launchpad/provider';
import { lookup } from '@/lib/email/resolve';
import { appDomain } from '@/lib/launchpad/service';
import d from './dashboard.module.css';

/** Launchpad section of the admin dashboard: apps at a glance, server load (with the memory alert) and shortcuts. */
export async function LaunchpadAdmin({ payload }: { payload: Payload }) {
  const count = async (where: Record<string, unknown>) => (await payload.count({ collection: 'launchpad-apps', where: where as never, overrideAccess: true })).totalDocs;
  const since = new Date(Date.now() - 86_400_000).toISOString();
  const [total, live, failed, suspended, deploys, failedDeploys, settings] = await Promise.all([
    count({}),
    count({ status: { equals: 'live' } }),
    count({ status: { equals: 'failed' } }),
    count({ status: { equals: 'suspended' } }),
    payload.count({ collection: 'launchpad-deployments', where: { createdAt: { greater_than: since } }, overrideAccess: true }).then((r) => r.totalDocs),
    payload.count({ collection: 'launchpad-deployments', where: { and: [{ createdAt: { greater_than: since } }, { status: { equals: 'failed' } }] }, overrideAccess: true }).then((r) => r.totalDocs),
    payload.findGlobal({ slug: 'launchpad-settings', depth: 0, overrideAccess: true }),
  ]);
  const alertAt = settings.ramAlertPercent ?? 75;
  let servers: { ref: string; name: string; ip: string; reachable: boolean; cpu: number | null; mem: number | null; disk: number | null; apps: number }[] = [];
  let serverError = '';
  try {
    const provider = getProvider();
    const list = await provider.listServers();
    servers = await Promise.all(list.map(async (s) => {
      const c = await provider.getServerCapacity(s.ref).catch(() => ({ cpuPct: 0, memoryPct: 0, diskPct: 0, apps: 0 }));
      return { ...s, cpu: c.cpuPct, mem: c.memoryPct, disk: c.diskPct, apps: c.apps };
    }));
  } catch (err) {
    serverError = err instanceof Error ? err.message : 'Couldn’t reach the deployment engine.';
  }
  // Default app addresses rely on a wildcard record: *.<app domain> → the app server
  const probe = `lp-check-${Date.now().toString(36)}.${appDomain()}`;
  const wildcard = await lookup(probe, 'A').catch(() => [] as string[]);
  const serverIp = process.env.LAUNCHPAD_APP_SERVER_IP;
  const wildcardOk = !!serverIp && wildcard.length > 0 && wildcard.every((ip) => ip === serverIp);
  const wildcardText = !serverIp ? `App server IP not set (LAUNCHPAD_APP_SERVER_IP), so *.${appDomain()} can’t be checked yet` : wildcardOk ? `*.${appDomain()} points to the app server (${serverIp})` : wildcard.length ? `*.${appDomain()} points to ${wildcard.join(', ')}, not the app server (${serverIp})` : `No wildcard record for *.${appDomain()} yet: default app addresses won’t load`;
  const hot = servers.filter((s) => s.mem != null && s.mem >= alertAt);

  return (
    <div className={d.grid} style={{ marginTop: 16 }}>
      <section className={d.card}>
        <h3>Launchpad {providerName() === 'mock' ? '(preview: simulated engine)' : ''}</h3>
        <ul className={d.list}>
          <li><a href="/admin/collections/launchpad-apps">{total} app{total === 1 ? '' : 's'}</a> · {live} live · <a href="/admin/collections/launchpad-apps?where[status][equals]=failed" className={failed ? d.warn : undefined}>{failed} failed</a> · <a href="/admin/collections/launchpad-apps?where[status][equals]=suspended">{suspended} suspended</a></li>
          <li><a href="/admin/collections/launchpad-deployments">{deploys} deployment{deploys === 1 ? '' : 's'} in 24 h</a>{failedDeploys ? <> · <span className={d.warn}>{failedDeploys} failed</span></> : null}</li>
          {hot.map((s) => <li key={s.ref}><a href="/admin/globals/launchpad-settings" className={d.bad}>{s.name}: memory at {s.mem}% (alert at {alertAt}%) — add capacity or move apps</a></li>)}
          <li className={wildcardOk ? undefined : d.warn}>DNS: {wildcardText}</li>
          <li><a href="/admin/globals/launchpad-settings">Launchpad settings</a>: portal visibility, server for new apps{settings.defaultServerRef ? ` (now ${settings.defaultServerRef})` : ''}, public page providers</li>
          <li className={d.muted}>To suspend an app, open it and set Status to Suspended (its container stops and its domains are paused). Set it back to Live to restart.</li>
        </ul>
      </section>
      <section className={d.card}>
        <h3>Servers and capacity</h3>
        {serverError ? <p className={d.muted}>{serverError}</p> : servers.length === 0 ? <p className={d.muted}>No servers connected yet.</p> : (
          <table className={d.table}>
            <tbody>
              {servers.map((s) => (
                <tr key={s.ref}>
                  <td><strong>{s.name}</strong><br /><span className={d.muted}>{s.ip} · {s.ref}{settings.defaultServerRef === s.ref ? ' · new apps' : ''}</span></td>
                  <td>CPU {s.cpu ?? "—"}{s.cpu == null ? "" : "%"}</td>
                  <td className={s.mem != null && s.mem >= alertAt ? d.bad : undefined}>RAM {s.mem ?? "—"}{s.mem == null ? "" : "%"}</td>
                  <td>Disk {s.disk ?? "—"}{s.disk == null ? "" : "%"}</td>
                  <td>{s.apps} apps {s.reachable ? '' : '· unreachable'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
