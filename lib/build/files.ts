import { safePath } from '@/lib/launchpad/bundle';
import { hasBackend } from './backend';
import { LOCKED, PACKAGES, packageJson, withBackend, type Files } from './template';

/**
 * Every change the AI makes to a project goes through here. Paths are checked, sizes are capped and the locked
 * setup files can't be touched, so a confused (or manipulated) model can't break the project or escape it.
 */

export const FILE_LIMITS = { files: 120, fileBytes: 120_000, totalBytes: 900_000 };
const ALLOWED = /\.(jsx?|tsx?|css|html|json|md|svg|txt)$/i;

export class FileError extends Error {}

export function checkPath(raw: string): string {
  const p = safePath(String(raw ?? '').trim());
  if (!p) throw new FileError(`"${raw}" isn't a valid file path.`);
  if (!ALLOWED.test(p)) throw new FileError(`${p}: only code, style, text and SVG files can be written.`);
  if (/(^|\/)(node_modules|dist|\.git)(\/|$)/.test(p) || /(^|\/)\.env/.test(p)) throw new FileError(`${p} can't be written.`);
  return p;
}

const size = (files: Files) => Object.values(files).reduce((n, t) => n + Buffer.byteLength(t), 0);

function checkLimits(files: Files) {
  if (Object.keys(files).length > FILE_LIMITS.files) throw new FileError(`A project can have at most ${FILE_LIMITS.files} files.`);
  if (size(files) > FILE_LIMITS.totalBytes) throw new FileError('The project is too large. Keep files short and split big ones.');
}

export function writeFile(files: Files, rawPath: string, content: string): Files {
  const path = checkPath(rawPath);
  if (LOCKED.has(path)) throw new FileError(`${path} is part of the fixed setup and can't be changed. Use add_package for packages.`);
  if (/^server\//.test(path) && !hasBackend(files)) throw new FileError(`${path}: server files need the database. Call enable_database first.`);
  const text = String(content ?? '');
  if (Buffer.byteLength(text) > FILE_LIMITS.fileBytes) throw new FileError(`${path} is too long. Split it into smaller files.`);
  const next = { ...files, [path]: text };
  checkLimits(next);
  return next;
}

export function editFile(files: Files, rawPath: string, oldText: string, newText: string): Files {
  const path = checkPath(rawPath);
  const current = files[path];
  if (current === undefined) throw new FileError(`${path} doesn't exist. Use write_file to create it.`);
  if (!oldText) throw new FileError('old_text is empty.');
  const at = current.indexOf(oldText);
  if (at === -1) throw new FileError(`The text to replace wasn't found in ${path}. Read the file again and copy it exactly.`);
  if (current.indexOf(oldText, at + 1) !== -1) throw new FileError(`The text to replace appears more than once in ${path}. Include more of the surrounding lines.`);
  return writeFile(files, path, current.slice(0, at) + newText + current.slice(at + oldText.length));
}

export function deleteFile(files: Files, rawPath: string): Files {
  const path = checkPath(rawPath);
  if (LOCKED.has(path) || path === 'index.html' || path === 'src/App.jsx' || path === 'server/routes.js') throw new FileError(`${path} is needed and can't be deleted.`);
  if (files[path] === undefined) throw new FileError(`${path} doesn't exist.`);
  const next = { ...files };
  delete next[path];
  return next;
}

/** Dependencies currently in package.json. */
export function dependencies(files: Files): string[] {
  try {
    return Object.keys((JSON.parse(files['package.json'] ?? '{}') as { dependencies?: Record<string, string> }).dependencies ?? {});
  } catch {
    return [];
  }
}

export function addPackage(files: Files, name: string, projectName: string): Files {
  const pkg = String(name ?? '').trim();
  if (!PACKAGES[pkg]) throw new FileError(`${pkg} isn't available. Available packages: ${Object.keys(PACKAGES).join(', ')}.`);
  return { ...files, 'package.json': packageJson(projectName, [...dependencies(files), pkg], hasBackend(files)) };
}

/** Database and sign-in (backend.ts): only on plans that include a database. */
export function enableDatabase(files: Files, projectName: string): Files {
  const next = withBackend(files, projectName, dependencies(files));
  checkLimits(next);
  return next;
}

/** A short listing for the model: paths and sizes. */
export const listing = (files: Files) =>
  Object.keys(files).sort().map((p) => `${p} (${Buffer.byteLength(files[p])} bytes)`).join('\n');
