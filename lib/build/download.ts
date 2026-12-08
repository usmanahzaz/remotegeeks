import { strToU8, zipSync } from 'fflate';
import { slugName, type Files } from './template';

/**
 * The customer's code as a zip: every file of the current version, in one folder named after the project, ready for
 * `npm install && npm run build`. Plain, standard files: nothing in it ties the site to RemoteGeeks.
 */
const GITIGNORE = 'node_modules\ndist\n.env\n.env.*\n.DS_Store\n';

export function codeZip(name: string, files: Files): { filename: string; data: Uint8Array } {
  const folder = slugName(name);
  const all: Files = { '.gitignore': GITIGNORE, ...files };
  const entries: Record<string, Uint8Array> = {};
  for (const [path, text] of Object.entries(all).sort(([a], [b]) => a.localeCompare(b))) entries[`${folder}/${path}`] = strToU8(text);
  // Fixed dates, so the same version always gives the same zip
  return { filename: `${folder}.zip`, data: zipSync(entries, { level: 6, mtime: new Date('2026-01-01T00:00:00Z') }) };
}
