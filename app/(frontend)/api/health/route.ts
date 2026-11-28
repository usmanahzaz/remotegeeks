import { NextResponse } from 'next/server';
import { getPayload } from 'payload';
import config from '@payload-config';
import { sql } from '@payloadcms/db-postgres';

/**
 * Health check for Railway deploys and uptime monitors. 200 when the database answers;
 * also reports when the background worker last ran (no secrets, no customer data).
 */
export const dynamic = 'force-dynamic';

export async function GET() {
  const started = Date.now();
  let db = false;
  try {
    const payload = await getPayload({ config });
    await (payload.db as unknown as { drizzle: { execute: (q: unknown) => Promise<unknown> } }).drizzle.execute(sql`select 1`);
    db = true;
  } catch {
    db = false;
  }
  const lastTick = (globalThis as { __rgLastTick?: number }).__rgLastTick ?? null;
  const worker = lastTick ? (Date.now() - lastTick < 5 * 60_000 ? 'ok' : 'stale') : 'starting';
  return NextResponse.json(
    { ok: db, db: db ? 'ok' : 'down', worker, workerLastRun: lastTick ? new Date(lastTick).toISOString() : null, ms: Date.now() - started },
    { status: db ? 200 : 503, headers: { 'Cache-Control': 'no-store' } },
  );
}
