import path from 'path';
import { fileURLToPath } from 'url';
import type { CollectionConfig } from 'payload';
import { everyone, staff } from '../access';

const dirname = path.dirname(fileURLToPath(import.meta.url));

/** Uploaded images. Files are stored in /media at the project root. */
export const Media: CollectionConfig = {
  slug: 'media',
  admin: { group: 'Content' },
  access: { read: everyone, create: staff('content', 'admin'), update: staff('content', 'admin'), delete: staff('content', 'admin') },
  upload: {
    staticDir: path.resolve(dirname, '../../media'),
    mimeTypes: ['image/*'],
  },
  fields: [{ name: 'alt', type: 'text', label: 'Alt text', admin: { description: 'Describe the image for screen readers.' } }],
};
