import 'server-only';
import { headers } from 'next/headers';

/**
 * Simple sliding-window rate limiter, kept in this server's memory (one Railway instance).
 * It slows down scripted abuse of sign-up, sign-in, password reset, search and public forms;
 * account lockout after failed passwords is handled separately by Payload (maxLoginAttempts).
 */
type Hits = number[];
const g = globalThis as { __rgRate?: Map<string, Hits> };
const store: Map<string, Hits> = (g.__rgRate ??= new Map<string, Hits>());

export const LIMITS = {
  login: { max: 10, windowMs: 10 * 60_000 },
  signup: { max: 5, windowMs: 60 * 60_000 },
  // All sign-ups together, from every address: far above a busy launch day, low enough to stop a bot run
  signupall: { max: 300, windowMs: 60 * 60_000 },
  reset: { max: 5, windowMs: 60 * 60_000 },
  verify: { max: 5, windowMs: 60 * 60_000 },
  // Two-step sign-in: code checks per IP (the account itself locks after 5 wrong codes), emailed codes, app setups
  twofactor: { max: 20, windowMs: 10 * 60_000 },
  twofactormail: { max: 6, windowMs: 15 * 60_000 },
  twofactorsetup: { max: 10, windowMs: 60 * 60_000 },
  // Passkey prompts and checks (each sign-in or setup takes two)
  passkey: { max: 40, windowMs: 10 * 60_000 },
  // Google / GitHub / LinkedIn sign-in (each takes two: start and return). Generous: mobile networks share addresses
  social: { max: 60, windowMs: 10 * 60_000 },
  search: { max: 60, windowMs: 60_000 },
  // The public Domains page: per visitor, and for everyone together (each search asks the registrar)
  publicsearch: { max: 20, windowMs: 60_000 },
  publicsearchall: { max: 600, windowMs: 60_000 },
  order: { max: 15, windowMs: 10 * 60_000 },
  form: { max: 5, windowMs: 10 * 60_000 },
  feedback: { max: 1, windowMs: 60 * 60_000 },
  cloudflare: { max: 10, windowMs: 60 * 60_000 },
  ticket: { max: 30, windowMs: 10 * 60_000 },
  dnsscan: { max: 12, windowMs: 10 * 60_000 },
  dnsfix: { max: 6, windowMs: 10 * 60_000 },
  lpedit: { max: 60, windowMs: 10 * 60_000 },
  lpapi: { max: 120, windowMs: 60_000 },
  // Bad tokens only (a missing token costs nothing). Claude's servers share one IP range for every customer, and an
  // expired access token is part of the normal refresh cycle, so this is a database guard, not a guessing guard
  // (tokens are 40+ random characters).
  lpapiauth: { max: 600, windowMs: 10 * 60_000 },
  // OAuth for AI apps: same shared-IP reason; registration happens once per customer connection
  lpoauthreg: { max: 300, windowMs: 60 * 60_000 },
  lpoauth: { max: 600, windowMs: 10 * 60_000 },
  lpstream: { max: 120, windowMs: 60_000 },
  // Browser crash reports (anyone can post one): a few per visitor is all that's useful
  clienterr: { max: 10, windowMs: 10 * 60_000 },
  lplogs: { max: 60, windowMs: 60_000 },
  // Build: the free plan preview (anyone, signed out too), for everyone together, and messages per account
  buildplan: { max: 12, windowMs: 60 * 60_000 },
  buildplanall: { max: 600, windowMs: 60 * 60_000 },
  buildmsg: { max: 40, windowMs: 10 * 60_000 },
  buildupload: { max: 40, windowMs: 10 * 60_000 },
  // Putting a Build site live (each one is a full build on the Launchpad servers)
  buildlive: { max: 20, windowMs: 60 * 60_000 },
  // Build plan checkout and upgrades, per account and per address (the $1.99 plan attracts card testing)
  buildcheckout: { max: 6, windowMs: 60 * 60_000 },
  buildcode: { max: 30, windowMs: 60 * 60_000 },
} as const;

import { ipFrom } from './client-ip';
export { ipFrom, isCloudflare } from './client-ip';

export async function clientIp() {
  return ipFrom(await headers());
}

/** Records a hit; returns false when the caller is over the limit for this bucket. */
export function hit(bucket: keyof typeof LIMITS, key: string) {
  const { max, windowMs } = LIMITS[bucket];
  const id = `${bucket}:${key}`;
  const now = Date.now();
  const recent = (store.get(id) ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= max) { store.set(id, recent); return false; }
  recent.push(now);
  store.set(id, recent);
  if (store.size > 50_000) for (const [k, v] of store) if (!v.some((t) => now - t < 3_600_000)) store.delete(k); // keep memory bounded
  return true;
}

/** Convenience for server actions: limit by IP (and an extra key such as the email). */
export async function allowed(bucket: keyof typeof LIMITS, extra?: string) {
  const ip = await clientIp();
  return hit(bucket, ip) && (extra ? hit(bucket, `${ip}|${extra.toLowerCase()}`) : true);
}

/** Counts open long-lived connections (log streams) per key; acquire returns a release function, or null when full. */
const g2 = globalThis as { __rgOpen?: Map<string, number> };
const open: Map<string, number> = (g2.__rgOpen ??= new Map<string, number>());
export function acquireSlot(key: string, max: number): (() => void) | null {
  const n = open.get(key) ?? 0;
  if (n >= max) return null;
  open.set(key, n + 1);
  let released = false;
  return () => { if (released) return; released = true; const m = (open.get(key) ?? 1) - 1; if (m <= 0) open.delete(key); else open.set(key, m); };
}

export const TOO_MANY = 'Too many attempts. Please wait a few minutes and try again.';
