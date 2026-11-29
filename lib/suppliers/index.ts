import type { Payload, PayloadRequest } from 'payload';
import { decrypt, isEncrypted } from '../crypto';
import { MockRegistrar } from './mock';
import { ResellerClubRegistrar } from './resellerclub/registrar';
import type { Registrar, SupplierLogger } from './types';
import type { EmailProvider } from './email-types';
import { MockEmail } from './mock-email';
import { TitanResellerClub } from './resellerclub/titan';
import { GoogleWorkspaceResellerClub, type WorkspaceAdmin } from './resellerclub/gworkspace';
import { MockWorkspace } from './mock-workspace';

export type SupplierMode = 'off' | 'test' | 'live' | 'mock';

/** The registrar to use right now, or null when ordering from the supplier is switched off / not configured. */
export async function getRegistrar(payload: Payload, log?: SupplierLogger, req?: PayloadRequest): Promise<{ registrar: Registrar; mode: SupplierMode } | null> {
  const s = (await payload.findGlobal({ slug: 'supplier-settings', overrideAccess: true, req })) as { mode?: SupplierMode; resellerId?: string | null; apiKeyEncrypted?: string | null };
  const mode = s.mode ?? 'off';
  if (mode === 'mock') return process.env.ALLOW_MOCK_SUPPLIER === 'true' ? { registrar: new MockRegistrar(), mode } : null;
  if (mode === 'test' || mode === 'live') {
    if (!s.resellerId || !s.apiKeyEncrypted || !isEncrypted(s.apiKeyEncrypted)) return null;
    return { registrar: new ResellerClubRegistrar({ resellerId: s.resellerId, apiKey: decrypt(s.apiKeyEncrypted), test: mode === 'test' }, log), mode };
  }
  return null;
}

/** The email provider (Titan via ResellerClub, or the mock), using the same supplier settings. */
export async function getEmailProvider(payload: Payload, log?: SupplierLogger, req?: PayloadRequest): Promise<EmailProvider | null> {
  const s = (await payload.findGlobal({ slug: 'supplier-settings', overrideAccess: true, req })) as { mode?: SupplierMode; resellerId?: string | null; apiKeyEncrypted?: string | null };
  const mode = s.mode ?? 'off';
  if (mode === 'mock') return process.env.ALLOW_MOCK_SUPPLIER === 'true' ? new MockEmail() : null;
  if ((mode === 'test' || mode === 'live') && s.resellerId && s.apiKeyEncrypted && isEncrypted(s.apiKeyEncrypted)) {
    return new TitanResellerClub({ resellerId: s.resellerId, apiKey: decrypt(s.apiKeyEncrypted), test: mode === 'test' }, 'titanmailglobal', log);
  }
  return null;
}

/** Google Workspace provider: an email provider that also sets up the Google admin and reports order details. */
export type WorkspaceProvider = EmailProvider & {
  setupAdmin(orderId: string, admin: WorkspaceAdmin): Promise<void>;
  details(orderId: string, domain?: string): Promise<import('./email-types').EmailOrderInfo>;
};

/** Google Workspace via ResellerClub (same supplier settings and client as everything else), or the mock. */
export async function getWorkspaceProvider(payload: Payload, log?: SupplierLogger, req?: PayloadRequest): Promise<WorkspaceProvider | null> {
  const s = (await payload.findGlobal({ slug: 'supplier-settings', overrideAccess: true, req })) as { mode?: SupplierMode; resellerId?: string | null; apiKeyEncrypted?: string | null };
  const mode = s.mode ?? 'off';
  if (mode === 'mock') return process.env.ALLOW_MOCK_SUPPLIER === 'true' ? new MockWorkspace() : null;
  if ((mode === 'test' || mode === 'live') && s.resellerId && s.apiKeyEncrypted && isEncrypted(s.apiKeyEncrypted)) {
    return new GoogleWorkspaceResellerClub({ resellerId: s.resellerId, apiKey: decrypt(s.apiKeyEncrypted), test: mode === 'test' }, log);
  }
  return null;
}

/** Writes each supplier request to the supplier log (secrets were already removed by the client). */
export const supplierLogger =
  (payload: Payload, orderItem?: number | string): SupplierLogger =>
  async (e) => {
    // Failed requests also go to the server log (action and error only; parameters can hold personal data)
    if (!e.ok) console.warn(`[supplier] ${e.action} failed: ${e.error ?? 'unknown error'} (${e.durationMs}ms)`);
    try {
      await payload.create({
        collection: 'supplier-transactions',
        overrideAccess: true,
        data: { provider: 'resellerclub', action: e.action, ok: e.ok, error: e.error, durationMs: e.durationMs, request: e.request, response: truncate(e.response), orderItem: orderItem ? Number(orderItem) : undefined },
      });
    } catch (err) {
      payload.logger.error({ err }, 'supplier log write failed');
    }
  };

/** Keep the log readable: big responses (price lists) are cut down. */
function truncate(v: unknown): Record<string, unknown> | unknown[] | string | number | boolean | null {
  const s = JSON.stringify(v ?? null);
  return s.length > 20_000 ? { truncated: true, preview: s.slice(0, 20_000) } : ((v ?? null) as Record<string, unknown> | null);
}
