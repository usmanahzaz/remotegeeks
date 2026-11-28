import { allowed } from '@/lib/rate-limit';
import { NextResponse } from 'next/server';
import { getPayload } from 'payload';
import config from '@payload-config';
import { validateContact, type ContactPayload } from '@/lib/contact';

/**
 * Contact form endpoint. Validates the JSON body and saves it to the CMS
 * ("Inbox → Contact messages"). Email notifications can hook in here later.
 */
export async function POST(request: Request) {
  if (!(await allowed('form'))) return NextResponse.json({ ok: false, error: 'rate_limited', message: 'Too many submissions. Please try again in a few minutes.' }, { status: 429 });
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'invalid_json' }, { status: 400 });
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return NextResponse.json({ ok: false, error: 'invalid_body' }, { status: 400 });
  }

  const errors = validateContact(body as Record<string, unknown>);
  if (Object.keys(errors).length > 0) {
    return NextResponse.json({ ok: false, errors }, { status: 422 });
  }

  const data = body as ContactPayload;
  try {
    const payload = await getPayload({ config });
    await payload.create({
      collection: 'contact-submissions',
      overrideAccess: true, // public visitors may create, never read or edit
      data: {
        topic: data.topic,
        name: data.name.trim(),
        email: data.email.trim(),
        company: data.company?.trim() || undefined,
        website: data.website?.trim() || undefined,
        message: data.message.trim(),
      },
    });
  } catch (err) {
    console.error('[contact] could not save submission', err);
    return NextResponse.json({ ok: false, error: 'server_error' }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
