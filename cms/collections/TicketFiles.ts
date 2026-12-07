import path from 'path';
import { fileURLToPath } from 'url';
import type { CollectionConfig } from 'payload';
import { anyStaff, customerStaff, isCustomerUser, nobody, staff } from '../access';
import { customerOrgIds } from './Organisations';

const dirname = path.dirname(fileURLToPath(import.meta.url));

export const TICKET_FILE_TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'application/pdf', 'text/plain', 'text/csv', 'application/zip'];
export const TICKET_FILE_MAX = 10 * 1024 * 1024;

/**
 * Screenshots and files attached to tickets. Private: served only through /api/ticket-files/file/…, which
 * checks the reader is staff or belongs to the ticket's organisation. Stored under media/ticket-files
 * (the persistent volume on live).
 */
export const TicketFiles: CollectionConfig = {
  slug: 'ticket-files',
  labels: { singular: 'Ticket file', plural: 'Ticket files' },
  admin: { group: 'Support', hidden: true },
  access: {
    read: async ({ req }) => (isCustomerUser(req.user) ? { organisation: { in: await customerOrgIds(req) } } : (customerStaff({ req }) as boolean)),
    create: nobody,
    update: nobody,
    delete: staff('admin'),
  },
  upload: {
    staticDir: path.resolve(dirname, '../../media/ticket-files'),
    mimeTypes: TICKET_FILE_TYPES,
    filesRequiredOnCreate: true,
    // Private: never kept by the CDN or a shared cache, and downloaded rather than opened in the page
    modifyResponseHeaders: ({ headers }) => {
      headers.set('Cache-Control', 'private, no-store, max-age=0');
      headers.set('X-Content-Type-Options', 'nosniff');
      return headers;
    },
  },
  fields: [
    { name: 'organisation', type: 'relationship', relationTo: 'organisations', required: true, index: true },
  ],
};
