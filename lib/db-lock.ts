import type { Payload } from 'payload';

/**
 * Runs `fn` only if no other server process is running the same job. During a deploy the old and the new instance
 * run side by side for a while, and each has its own background worker: without this, jobs that charge cards
 * (renewals) or report usage could run twice at the same moment.
 *
 * Uses a PostgreSQL session advisory lock held on one dedicated connection for the duration of `fn`. Returns
 * `undefined` (and does nothing) when another process holds the lock.
 */
type Pool = { connect: () => Promise<{ query: (sql: string, params?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }>; release: () => void }> };

const keyOf = (name: string) => {
  let h = 0;
  for (const c of name) h = (Math.imul(h, 31) + c.charCodeAt(0)) | 0;
  return h;
};

export async function withDbLock<T>(payload: Payload, name: string, fn: () => Promise<T>, opts: { wait?: boolean } = {}): Promise<T | undefined> {
  const pool = (payload.db as unknown as { pool?: Pool }).pool;
  if (!pool) return fn(); // not PostgreSQL (tests): nothing to coordinate with
  const client = await pool.connect();
  const key = keyOf(`rg:${name}`);
  try {
    if (opts.wait) {
      // Waits its turn (at most 30 s): for short per-account checks such as "is there room for one more app?"
      await client.query("SET statement_timeout = '30s'");
      await client.query('SELECT pg_advisory_lock(42, $1)', [key]);
      await client.query('SET statement_timeout = 0');
    } else {
      const { rows } = await client.query('SELECT pg_try_advisory_lock(42, $1) AS ok', [key]);
      if (!rows[0]?.ok) return undefined;
    }
    try {
      return await fn();
    } finally {
      await client.query('SELECT pg_advisory_unlock(42, $1)', [key]).catch(() => undefined);
    }
  } finally {
    client.release();
  }
}

/** Runs `fn` for one account at a time (waits for the previous call): plan limits checked and used without a race. */
export async function oneAtATime<T>(payload: Payload, name: string, fn: () => Promise<T>): Promise<T> {
  return (await withDbLock(payload, name, fn, { wait: true })) as T;
}

/** True for an engine "not found" (the resource is already gone, so deleting it is done). */
export const isGone = (err: unknown) => /^404 /.test((err as { detail?: string })?.detail ?? '');
