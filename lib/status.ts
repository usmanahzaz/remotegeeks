import 'server-only';
import tls from 'tls';
import { unstable_cache } from 'next/cache';
import { getPayload } from 'payload';
import config from '@payload-config';
import { getStripe, isStripeConfigured } from '@/lib/billing/stripe';
import { getProvider, providerName } from '@/lib/launchpad/provider';
import { getRegistrar } from '@/lib/suppliers';

/**
 * The public status page: live checks of what customers depend on, run when someone looks (at most once a minute).
 * Each check asks the real thing a real question (the database a query, the deployment servers for their list, …), so
 * "Operational" means it answered just now. Nothing here names a supplier or exposes an address: only a state and a
 * sentence anyone can read. There is no incident history yet; this shows the present.
 */

export type State = 'ok' | 'degraded' | 'down' | 'unknown';
export type Check = { key: string; name: string; about: string; state: State; note?: string };
export type Status = { checkedAt: string; overall: State; checks: Check[] };

const TIMEOUT = 8000;
const within = <T>(p: Promise<T>, ms = TIMEOUT): Promise<T> => Promise.race([p, new Promise<never>((_, no) => setTimeout(() => no(new Error('timeout')), ms))]);

type Result = { state: State; note?: string };
const DEFS: { key: string; name: string; about: string; run: () => Promise<Result> }[] = [
  {
    key: 'portal', name: 'Website and customer portal', about: 'Signing in, your dashboard and your account data.',
    run: async () => {
      const payload = await getPayload({ config });
      await payload.count({ collection: 'plans', overrideAccess: true });
      return { state: 'ok' };
    },
  },
  {
    key: 'deploys', name: 'Launchpad deployments', about: 'Building and deploying apps from GitHub, uploads and templates.',
    run: async () => {
      if (providerName() === 'mock') return { state: 'unknown', note: 'Not connected in this environment.' };
      await getProvider().listServers();
      return { state: 'ok' };
    },
  },
  {
    key: 'apps', name: 'App servers', about: 'The servers your deployed apps and databases run on.',
    run: async () => {
      if (providerName() === 'mock') return { state: 'unknown', note: 'Not connected in this environment.' };
      const servers = await getProvider().listServers();
      const up = servers.filter((s) => s.reachable).length;
      if (!servers.length) return { state: 'unknown' };
      return up === servers.length ? { state: 'ok' } : up === 0 ? { state: 'down', note: 'App servers are not answering.' } : { state: 'degraded', note: 'One app server is not answering; apps on the others are unaffected.' };
    },
  },
  {
    key: 'domains', name: 'Domain search and registration', about: 'Searching for names, registering, renewing and transferring domains.',
    run: async () => {
      const payload = await getPayload({ config });
      const r = await getRegistrar(payload);
      if (!r) return { state: 'unknown', note: 'Not connected in this environment.' };
      const [a] = await r.registrar.checkAvailability(['example.com']);
      return a && a.status !== 'unknown' ? { state: 'ok' } : { state: 'degraded', note: 'Domain searches are slow or incomplete right now.' };
    },
  },
  {
    key: 'email', name: 'Premium Email', about: 'Sending and receiving mail on Premium Email mailboxes.',
    run: () => new Promise<Result>((yes) => {
      const done = (r: Result) => { socket.destroy(); yes(r); };
      const socket = tls.connect({ host: 'imap.titan.email', port: 993, servername: 'imap.titan.email', timeout: 6000 }, () => done({ state: 'ok' }));
      socket.on('timeout', () => done({ state: 'degraded', note: 'Mail servers are slow to answer.' }));
      socket.on('error', () => done({ state: 'down', note: 'Mail servers are not answering.' }));
    }),
  },
  {
    key: 'payments', name: 'Payments', about: 'Checkout, renewals and invoices.',
    run: async () => {
      if (!isStripeConfigured()) return { state: 'unknown', note: 'Not connected in this environment.' };
      await getStripe().products.list({ limit: 1 });
      return { state: 'ok' };
    },
  },
];

const RANK: Record<State, number> = { ok: 0, unknown: 0, degraded: 1, down: 2 };

async function runChecks(): Promise<Status> {
  const checks = await Promise.all(DEFS.map(async ({ run, ...d }): Promise<Check> => {
    try {
      return { ...d, ...(await within(run())) };
    } catch (err) {
      console.error(`[status] ${d.key} check failed`, err instanceof Error ? err.message : err);
      // The portal check failing means the database didn't answer; anything else simply didn't respond in time
      return { ...d, state: 'down', note: 'Not responding right now. We’re looking into it.' };
    }
  }));
  const overall = checks.reduce<State>((worst, c) => (RANK[c.state] > RANK[worst] ? c.state : worst), 'ok');
  return { checkedAt: new Date().toISOString(), overall, checks };
}

/** Cached for a minute: a busy status page (or someone reloading it) must never become load on what it checks. */
export const systemStatus = unstable_cache(runChecks, ['system-status'], { revalidate: 60 });
