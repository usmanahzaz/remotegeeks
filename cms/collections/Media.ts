import path from 'path';
import { fileURLToPath } from 'url';
import type { Access, CollectionConfig } from 'payload';
import { everyone, staff } from '../access';

const dirname = path.dirname(fileURLToPath(import.meta.url));

/**
 * Uploaded images. Files are stored in /media at the project root.
 *
 * Private files also live under that folder (support attachments in media/ticket-files, app source archives in
 * media/launchpad-bundles). The public file address /api/media/file/<name> must only ever serve a file that is a
 * Media image, so file downloads are limited to names that belong to a Media record: a name like
 * "ticket-files%2Fx.png" matches none and is refused.
 */
export const mediaRead: Access = (args) => (args.isReadingStaticFile ? { filename: { exists: true } } : everyone(args));

export const Media: CollectionConfig = {
  slug: 'media',
  admin: { group: 'Content' },
  access: { read: mediaRead, create: staff('content', 'admin'), update: staff('content', 'admin'), delete: staff('content', 'admin') },
  upload: {
    staticDir: path.resolve(dirname, '../../media'),
    mimeTypes: ['image/*'],
  },
  fields: [{ name: 'alt', type: 'text', label: 'Alt text', admin: { description: 'Describe the image for screen readers.' } }],
};
