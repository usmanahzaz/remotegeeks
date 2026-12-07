import { allowed } from '@/lib/rate-limit';
import { NextResponse } from 'next/server';
import { getPayload } from 'payload';
import config from '@payload-config';
import { layout } from '@/cms/emails';
import { validateEarlyAccess, type EarlyAccessPayload } from '@/lib/early-access';

/**
 * Coming soon sign-up. Saves to Inbox → Early access (a repeat sign-up updates the same
 * record) and sends a short confirmation email. `website` is a honeypot for bots.
 */
export async function POST(request: Request) {
  if (!(await allowed('form'))) return NextResponse.json({ ok: false, error: 'rate_limited', message: 'Too many submissions. Please try again in a few minutes.' }, { status: 429 });
  let body: Record<string, unknown>;
  try {
    body = await request.json();
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error();
  } catch {
    return NextResponse.json({ ok: false, error: 'invalid_body' }, { status: 400 });
  }
  if (typeof body.website === 'string' && body.website.trim()) return NextResponse.json({ ok: true }); // bot

  const errors = validateEarlyAccess(body);
  if (Object.keys(errors).length) return NextResponse.json({ ok: false, errors }, { status: 422 });

  const d = body as EarlyAccessPayload;
  const data = {
    name: d.name.trim(),
    email: d.email.trim().toLowerCase(),
    company: d.company?.trim() || undefined,
    interest: d.interest,
    message: d.message?.trim() || undefined,
  };

  try {
    const payload = await getPayload({ config });
    const { docs } = await payload.find({ collection: 'early-access', where: { email: { equals: data.email } }, limit: 1, overrideAccess: true });
    if (docs[0]) {
      // Already on the list: anyone can type any email, so the existing details are never replaced. A new message is
      // added for staff to read, and no email is sent (nothing to send to an address we can't confirm is theirs)
      if (data.message) await payload.update({ collection: 'early-access', id: docs[0].id, overrideAccess: true, data: { message: `${docs[0].message ? `${docs[0].message}\n\n` : ''}[${new Date().toISOString().slice(0, 10)}] ${data.message}`.slice(0, 5000) } });
    } else {
      await payload.create({ collection: 'early-access', overrideAccess: true, data: { ...data, status: 'new' } });
      await payload
        .sendEmail({
          to: data.email,
          subject: 'You’re on the RemoteGeeks early access list',
          html: layout(
            'Thanks for your interest',
            `<p>Hi ${data.name.replace(/[<>&"']/g, '').replace(/https?:\/\/\S+|www\.\S+/gi, '').slice(0, 60)}, thanks for asking about early access to RemoteGeeks.</p><p>We’re signing our first customers on founding contracts and will get back to you within one working day.</p>`,
          ),
        })
        .catch((err: unknown) => payload.logger.error({ err }, 'waitlist confirmation email failed'));
    }
  } catch (err) {
    console.error('[waitlist] could not save sign-up', err);
    return NextResponse.json({ ok: false, error: 'server_error' }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
