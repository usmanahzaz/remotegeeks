import type { Payload } from 'payload';
import { audit } from '../../cms/audit';

/** Tell owners/admins something needs them (email + audit log). Never throws. */
export async function notifyStaff(payload: Payload, subject: string, text: string, meta?: Record<string, unknown>) {
  await audit(payload, { action: 'staff.alert', actorType: 'system', meta: { subject, text, ...meta } });
  try {
    const { docs } = await payload.find({ collection: 'users', where: { role: { in: ['owner', 'admin'] } }, limit: 20, depth: 0, overrideAccess: true });
    const to = docs.map((u) => u.email).filter(Boolean);
    if (to.length) await payload.sendEmail({ to, subject: `[RemoteGeeks] ${subject}`, text });
  } catch (err) {
    payload.logger.warn({ err, subject }, 'staff alert email not sent');
  }
}
