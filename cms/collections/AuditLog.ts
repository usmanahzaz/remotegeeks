import type { CollectionConfig } from 'payload';
import { nobody, ownerOrAdmin } from '../access';

/** Append-only record of sensitive actions. Written only by server code (see cms/audit.ts). */
export const AuditLog: CollectionConfig = {
  slug: 'audit-log',
  labels: { singular: 'Audit entry', plural: 'Audit log' },
  admin: {
    group: 'Admin',
    useAsTitle: 'action',
    defaultColumns: ['createdAt', 'action', 'actorType', 'actorEmail', 'entity', 'ip'],
    description: 'Who did what, and when. Entries cannot be edited or deleted.',
  },
  access: { read: ownerOrAdmin, create: nobody, update: nobody, delete: nobody },
  defaultSort: '-createdAt',
  fields: [
    { name: 'action', type: 'text', required: true, index: true },
    { name: 'actorType', type: 'select', options: ['staff', 'customer', 'system', 'anonymous'], index: true },
    { name: 'actorId', type: 'text', index: true },
    { name: 'actorEmail', type: 'text' },
    { name: 'entity', type: 'text', index: true },
    { name: 'entityId', type: 'text', index: true },
    { name: 'ip', type: 'text' },
    { name: 'userAgent', type: 'text' },
    { name: 'meta', type: 'json' },
  ],
};
