import { getPayload } from 'payload';
import config from '@payload-config';
import { MockProvider, type MockAppView } from './mock';
import { CoolifyProvider } from './coolify';
import type { DeploymentProvider } from './types';

export * from './types';

/** The mock engine reads the app's current settings from our database (it keeps no state itself). */
async function resolveMockApp(ref: string): Promise<MockAppView | null> {
  const payload = await getPayload({ config });
  const { docs } = await payload.find({ collection: 'launchpad-apps', where: { providerRef: { equals: ref } }, limit: 1, depth: 0, overrideAccess: true });
  const app = docs[0];
  if (!app) return null;
  const env = await payload.find({ collection: 'launchpad-env-vars', where: { app: { equals: app.id } }, limit: 500, depth: 0, overrideAccess: true });
  return {
    name: app.name,
    repo: app.source?.repo ?? null,
    framework: app.build?.framework ?? 'app',
    buildPack: app.build?.buildPack ?? 'nixpacks',
    installCommand: app.build?.installCommand,
    buildCommand: app.build?.buildCommand,
    startCommand: app.build?.startCommand,
    port: app.network?.port ?? 3000,
    envKeys: env.docs.map((e) => e.key),
    limits: { cpus: app.limits?.cpus ?? 0.5, memoryMb: app.limits?.memoryMb ?? 512 },
    running: app.status === 'live',
  };
}

let instance: DeploymentProvider | null = null;

/** DEPLOYMENT_PROVIDER=mock (default) | coolify. */
export function getProvider(): DeploymentProvider {
  if (instance) return instance;
  const kind = (process.env.DEPLOYMENT_PROVIDER ?? 'mock').toLowerCase();
  instance = kind === 'coolify'
    ? new CoolifyProvider({
        url: process.env.COOLIFY_API_URL ?? '',
        token: process.env.COOLIFY_API_TOKEN ?? '',
        serverUuid: process.env.COOLIFY_SERVER_UUID,
        githubAppUuid: process.env.COOLIFY_GITHUB_APP_UUID,
        github: process.env.GITHUB_APP_ID && process.env.GITHUB_APP_CLIENT_ID && process.env.GITHUB_APP_CLIENT_SECRET && process.env.COOLIFY_GITHUB_KEY_UUID
          ? { appId: process.env.GITHUB_APP_ID, clientId: process.env.GITHUB_APP_CLIENT_ID, clientSecret: process.env.GITHUB_APP_CLIENT_SECRET, webhookSecret: process.env.GITHUB_APP_WEBHOOK_SECRET, keyUuid: process.env.COOLIFY_GITHUB_KEY_UUID }
          : undefined,
        environment: process.env.COOLIFY_ENVIRONMENT,
      })
    : new MockProvider(resolveMockApp);
  return instance;
}

export const providerName = () => ((process.env.DEPLOYMENT_PROVIDER ?? 'mock').toLowerCase() === 'coolify' ? 'coolify' : 'mock');
