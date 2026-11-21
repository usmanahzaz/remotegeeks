import type {
  CollectionAfterChangeHook,
  CollectionAfterDeleteHook,
  CollectionAfterLoginHook,
  Payload,
  PayloadRequest,
} from 'payload';

/**
 * Append-only audit trail. Every sensitive action writes one entry.
 * Never let audit failures break the action itself — log and continue.
 */
export type AuditEntry = {
  action: string; // e.g. "customer.signup", "users.update", "auth.login_failed"
  actorType?: 'staff' | 'customer' | 'system' | 'anonymous';
  actorId?: string;
  actorEmail?: string;
  entity?: string; // collection slug
  entityId?: string;
  ip?: string;
  userAgent?: string;
  meta?: Record<string, unknown>;
};

export async function audit(payload: Payload, entry: AuditEntry) {
  try {
    await payload.create({ collection: 'audit-log', overrideAccess: true, data: { actorType: 'system', ...entry } });
  } catch (err) {
    payload.logger.error({ err, entry }, 'audit log write failed');
  }
}

/** Who is acting, from a Payload request (staff, customer or nobody). */
export function actorFrom(req?: Partial<PayloadRequest> | null): Pick<AuditEntry, 'actorType' | 'actorId' | 'actorEmail' | 'ip' | 'userAgent'> {
  const user = req?.user as { id?: string | number; email?: string; collection?: string } | null | undefined;
  const headers = req?.headers;
  return {
    // No user + no browser headers = our own server code (local API), not a visitor
    actorType: user ? (user.collection === 'customers' ? 'customer' : 'staff') : headers?.get?.('user-agent') ? 'anonymous' : 'system',
    actorId: user?.id != null ? String(user.id) : undefined,
    actorEmail: user?.email,
    ip: headers?.get?.('x-forwarded-for')?.split(',')[0]?.trim() || headers?.get?.('x-real-ip') || undefined,
    userAgent: headers?.get?.('user-agent') || undefined,
  };
}

/** Fields never copied into the audit log. */
const REDACT = new Set(['password', 'hash', 'salt', 'resetPasswordToken', '_verificationToken', 'apiKey', 'secret', 'token']);
/** Bookkeeping fields that change on their own and aren't meaningful edits. */
const IGNORE = new Set(['updatedAt', 'createdAt', 'id', 'sessions', 'loginAttempts', 'lockUntil', 'resetPasswordExpiration', 'lastLoginAt']);
/** Join fields (lists of related documents) come back as { docs: [...] } and aren't stored on the document. */
const isJoin = (v: unknown) => !!v && typeof v === 'object' && !Array.isArray(v) && 'docs' in (v as object);

function changedFields(doc: Record<string, unknown>, prev?: Record<string, unknown>) {
  if (!prev) return undefined;
  return Object.keys(doc).filter(
    (k) => !IGNORE.has(k) && !REDACT.has(k) && !isJoin(doc[k]) && !isJoin(prev[k]) && JSON.stringify(doc[k]) !== JSON.stringify(prev[k]),
  );
}

/** Hooks that record create/update/delete on a collection. */
export function auditHooks(slug: string): {
  afterChange: CollectionAfterChangeHook[];
  afterDelete: CollectionAfterDeleteHook[];
} {
  return {
    afterChange: [
      async ({ doc, previousDoc, operation, req, context }) => {
        if (context?.skipAudit) return doc;
        const changed = operation === 'update' ? changedFields(doc, previousDoc) : undefined;
        if (operation === 'update' && changed && changed.length === 0) return doc;
        await audit(req.payload, { action: `${slug}.${operation}`, entity: slug, entityId: String(doc.id), meta: changed ? { changed } : undefined, ...actorFrom(req) });
        return doc;
      },
    ],
    afterDelete: [
      async ({ doc, req }) => {
        await audit(req.payload, { action: `${slug}.delete`, entity: slug, entityId: String(doc.id), ...actorFrom(req) });
        return doc;
      },
    ],
  };
}

export const auditLogin = (slug: string): CollectionAfterLoginHook => async ({ req, user }) => {
  await audit(req.payload, {
    action: 'auth.login',
    entity: slug,
    entityId: String(user.id),
    ...actorFrom(req),
    actorType: slug === 'customers' ? 'customer' : 'staff',
    actorId: String(user.id),
    actorEmail: user.email as string,
  });
  return user;
};
