import { NextResponse } from 'next/server';
import { getPayload } from 'payload';
import config from '@payload-config';
import { headers } from 'next/headers';

// A few answers per visitor per article is all that's useful (kept in this server's memory)
const seen = new Map<string, number>();
async function firstAnswer(slug: string) {
  const h = await headers();
  const ip = h.get('cf-connecting-ip') ?? h.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown';
  const key = `${ip}:${slug}`;
  const now = Date.now();
  if (seen.size > 5000) for (const [k, t] of seen) if (now - t > 3_600_000) seen.delete(k);
  if (now - (seen.get(key) ?? 0) < 3_600_000) return false;
  seen.set(key, now);
  return true;
}

/** “Was this article helpful?” Adds one to the article's Found it helpful / Not helpful count. */
export async function POST(request: Request) {
  let body: { slug?: unknown; helpful?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'invalid_body' }, { status: 400 });
  }
  const slug = typeof body?.slug === 'string' && /^[a-z0-9-]{1,120}$/.test(body.slug) ? body.slug : null;
  if (!slug || typeof body.helpful !== 'boolean') return NextResponse.json({ ok: false, error: 'invalid_body' }, { status: 422 });
  if (!(await firstAnswer(slug))) return NextResponse.json({ ok: true }); // already counted

  try {
    const payload = await getPayload({ config });
    const { docs } = await payload.find({ collection: 'articles', where: { slug: { equals: slug }, status: { equals: 'published' } }, limit: 1, depth: 0, overrideAccess: true });
    const doc = docs[0];
    if (!doc) return NextResponse.json({ ok: false, error: 'not_found' }, { status: 404 });
    const field = body.helpful ? 'helpfulYes' : 'helpfulNo';
    await payload.update({ collection: 'articles', id: doc.id, depth: 0, overrideAccess: true, context: { skipRevalidate: true }, data: { [field]: (doc[field] ?? 0) + 1 } });
  } catch (err) {
    console.error('[resources] could not save feedback', err);
    return NextResponse.json({ ok: false, error: 'server_error' }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
