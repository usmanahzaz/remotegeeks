import { NextResponse } from 'next/server';
import { getPayload } from 'payload';
import config from '@payload-config';
import { allowed } from '@/lib/rate-limit';

/**
 * Newsletter sign-up from /resources and articles. Saves to Inbox → Newsletter; signing up again with the same
 * address re-subscribes it. `website` is a honeypot for bots.
 */
export async function POST(request: Request) {
  if (!(await allowed('form'))) return NextResponse.json({ ok: false, error: 'rate_limited' }, { status: 429 });
  let body: Record<string, unknown>;
  try {
    body = await request.json();
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error();
  } catch {
    return NextResponse.json({ ok: false, error: 'invalid_body' }, { status: 400 });
  }
  if (typeof body.website === 'string' && body.website.trim()) return NextResponse.json({ ok: true }); // bot

  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return NextResponse.json({ ok: false, error: 'invalid_email' }, { status: 422 });
  const source = typeof body.source === 'string' && /^\/[\w/-]{0,120}$/.test(body.source) ? body.source : undefined;

  try {
    const payload = await getPayload({ config });
    const { docs } = await payload.find({ collection: 'newsletter-subscribers', where: { email: { equals: email } }, limit: 1, overrideAccess: true });
    if (docs[0]) {
      if (docs[0].status !== 'subscribed') await payload.update({ collection: 'newsletter-subscribers', id: docs[0].id, overrideAccess: true, data: { status: 'subscribed' } });
    } else {
      await payload.create({ collection: 'newsletter-subscribers', overrideAccess: true, data: { email, source, status: 'subscribed' } });
    }
  } catch (err) {
    console.error('[newsletter] could not save sign-up', err);
    return NextResponse.json({ ok: false, error: 'server_error' }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
