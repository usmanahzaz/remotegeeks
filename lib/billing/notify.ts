import type { Payload } from 'payload';

/** Email the organisation's billing contact (falls back to its owners). Never throws. */
export async function notifyCustomer(payload: Payload, organisationId: number, subject: string, html: string) {
  try {
    const org = await payload.findByID({ collection: 'organisations', id: organisationId, depth: 0, overrideAccess: true });
    let to = org.billingEmail ? [org.billingEmail] : [];
    if (!to.length) {
      const { docs } = await payload.find({ collection: 'memberships', where: { organisation: { equals: organisationId }, role: { equals: 'owner' } }, depth: 1, limit: 5, overrideAccess: true });
      to = docs.map((m) => (typeof m.customer === 'object' ? m.customer?.email : null)).filter((e): e is string => !!e);
    }
    if (to.length) await payload.sendEmail({ to, subject, html });
  } catch (err) {
    payload.logger.warn({ err, subject, organisationId }, 'customer email not sent');
  }
}
