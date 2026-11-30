import { getPayload } from 'payload';
import config from '@payload-config';
import { MockProvider, type MockAppView } from './mock';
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

/** DEPLOYMENT_PROVIDER=mock (default) | coolify (milestone 3). */
export function getProvider(): DeploymentProvider {
  if (instance) return instance;
  const kind = (process.env.DEPLOYMENT_PROVIDER ?? 'mock').toLowerCase();
  if (kind === 'coolify') throw new Error('The Coolify provider arrives in Launchpad milestone 3. Set DEPLOYMENT_PROVIDER=mock for now.');
  instance = new MockProvider(resolveMockApp);
  return instance;
}

export const providerName = () => ((process.env.DEPLOYMENT_PROVIDER ?? 'mock').toLowerCase() === 'coolify' ? 'coolify' : 'mock');
