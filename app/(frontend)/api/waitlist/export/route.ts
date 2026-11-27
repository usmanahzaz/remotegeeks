import { headers } from 'next/headers';
import { getPayload } from 'payload';
import config from '@payload-config';

/** CSV of every early-access sign-up, for staff signed in to the admin. */
export async function GET() {
  const payload = await getPayload({ config });
  const { user } = await payload.auth({ headers: await headers() });
  if (!user || user.collection !== 'users') return new Response('Sign in to the admin first.', { status: 401 });

  // Access-checked as the signed-in staff member
  const { docs } = await payload.find({ collection: 'early-access', user, overrideAccess: false, limit: 0, pagination: false, sort: '-createdAt' });
  const cols = ['name', 'email', 'company', 'interest', 'status', 'message', 'notes', 'createdAt'] as const;
  const cell = (v: unknown) => {
    let s = v == null ? '' : String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // stop spreadsheet formula injection
    return `"${s.replace(/"/g, '""')}"`;
  };
  const csv = [cols.join(','), ...docs.map((d) => cols.map((c) => cell((d as unknown as Record<string, unknown>)[c])).join(','))].join('\r\n');
  return new Response(csv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="early-access-${new Date().toISOString().slice(0, 10)}.csv"`,
      'Cache-Control': 'no-store',
    },
  });
}
