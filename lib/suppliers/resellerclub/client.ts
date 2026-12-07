import { SupplierError, type SupplierLogger } from '../types';

/**
 * Minimal client for ResellerClub's HTTP API (https://httpapi.com/api, demo: https://test.httpapi.com/api).
 * Auth is reseller ID + API key as query parameters; the calling server's IP must be whitelisted in
 * ResellerClub (Settings → API). Requests and responses are logged without secrets.
 */
export type RcConfig = { resellerId: string; apiKey: string; test: boolean; timeoutMs?: number };
type Params = Record<string, string | number | boolean | (string | number)[] | undefined | null>;

const SECRET_PARAMS = new Set(['api-key', 'auth-userid', 'passwd', 'auth-code', 'new-passwd']);
/** Response fields never written to the supplier log (transfer codes, passwords). */
const SECRET_FIELD = /domsecret|auth.?code|passw|secret|password|sso_?url|iframe_?url/i;
function scrub(v: unknown, depth = 0): unknown {
  if (depth > 8 || v == null || typeof v !== 'object') return v;
  if (Array.isArray(v)) return v.map((x) => scrub(x, depth + 1));
  return Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([k, x]) => [k, SECRET_FIELD.test(k) ? '[redacted]' : scrub(x, depth + 1)]));
}

export class RcClient {
  constructor(private cfg: RcConfig, private log?: SupplierLogger) {}

  get base() {
    return this.cfg.test ? 'https://test.httpapi.com/api' : 'https://httpapi.com/api';
  }

  async call<T = unknown>(method: 'GET' | 'POST' | 'PATCH' | 'DELETE', path: string, params: Params = {}, action = path): Promise<T> {
    const qs = new URLSearchParams();
    qs.append('auth-userid', this.cfg.resellerId);
    qs.append('api-key', this.cfg.apiKey);
    for (const [k, v] of Object.entries(params)) {
      if (v === undefined || v === null) continue;
      for (const item of Array.isArray(v) ? v : [v]) qs.append(k, String(item));
    }
    const safe = Object.fromEntries(Object.entries(params).filter(([k]) => !SECRET_PARAMS.has(k)));
    const started = Date.now();
    let res: Response;
    try {
      // The Titan REST API (paths under ../restapi) expects form-encoded requests with these headers
      const rest = path.startsWith('../restapi');
      const headers: Record<string, string> = rest ? { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded', type: 'text', enabled: 'true' } : { Accept: 'application/json' };
      res = await fetch(`${this.base}/${path}?${qs}`, { method, signal: AbortSignal.timeout(this.cfg.timeoutMs ?? 30_000), headers, ...(rest && method !== 'GET' ? { body: '' } : {}) });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      await this.log?.({ action, request: safe, ok: false, error: msg, durationMs: Date.now() - started });
      throw new SupplierError('retry', `ResellerClub could not be reached: ${msg}`);
    }
    const text = await res.text();
    let body: unknown = text;
    try { body = JSON.parse(text); } catch { /* some endpoints return a bare number or text */ }
    const errorMessage = rcError(res.status, body);
    await this.log?.({ action, request: safe, response: typeof body === 'string' ? `HTTP ${res.status}: ${body.slice(0, 500)}` : scrub(body), ok: !errorMessage, error: errorMessage ? errorMessage.slice(0, 500) : undefined, durationMs: Date.now() - started });
    if (errorMessage) throw classify(res.status, errorMessage, isRcError(body));
    return body as T;
  }
}

/** ResellerClub answered with its own {"status":"ERROR","message":…} (often with HTTP 500). */
/** The Titan REST API answers with {"error":"…"} instead (and "NoError" on success). */
const restError = (body: unknown) => {
  const e = body && typeof body === 'object' ? (body as Record<string, unknown>).error : undefined;
  return typeof e === 'string' && e && e !== 'NoError' ? e : null;
};
const isRcError = (body: unknown) => (!!body && typeof body === 'object' && String((body as Record<string, unknown>).status ?? '').toUpperCase() === 'ERROR') || !!restError(body);

function rcError(status: number, body: unknown): string | null {
  if (body && typeof body === 'object') {
    const b = body as Record<string, unknown>;
    if (String(b.status ?? '').toUpperCase() === 'ERROR') return String(b.message ?? b.error ?? 'Unknown ResellerClub error');
    // DNS and Titan calls report failures as {"error": "..."}, sometimes with HTTP 200
    if (restError(body)) return restError(body);
  }
  if (status >= 400) return typeof body === 'string' && body ? (/<html/i.test(body) ? `ResellerClub returned an error page (HTTP ${status}): ${body.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 200)}` : body.slice(0, 300)) : `HTTP ${status}`;
  return null;
}

function classify(status: number, message: string, explicitError = false): SupplierError {
  const m = message.toLowerCase();
  if (/insufficient|not enough (funds|balance)|low balance|add funds/.test(m)) return new SupplierError('funds', message);
  if (status === 401 || status === 403 || /api.?key|access denied|ip address|not authori[sz]ed|whitelist|invalid credentials|authentication failed|reseller.{0,20}(inactive|suspended)/.test(m)) return new SupplierError('auth', message);
  if (status === 429 || /timeout|temporar|try again|service unavailable/.test(m)) return new SupplierError('retry', message);
  // ResellerClub sends its normal "not found"/validation errors with HTTP 500, so a 500 only means
  // "try again later" when it isn't one of its explicit error answers
  if (status >= 500 && !explicitError) return new SupplierError('retry', message);
  return new SupplierError('fatal', message);
}
