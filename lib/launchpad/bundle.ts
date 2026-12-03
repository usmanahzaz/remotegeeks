import crypto from 'crypto';
import zlib from 'zlib';
import { unzipSync } from 'fflate';

/**
 * Deploying without GitHub: the customer's files arrive as a zip (portal) or a list of files (an AI tool).
 * Nothing from the upload is trusted: paths are normalised, anything that could escape the folder is refused, junk and
 * secrets files are left out, sizes are capped before anything is unpacked, and we write our own archive from what
 * passed (the customer's archive itself is never handed to the build).
 */

export type BundleFile = { path: string; data: Buffer };
export class BundleError extends Error {}

export const LIMITS = {
  zipBytes: 50 * 1024 * 1024,
  totalBytes: 150 * 1024 * 1024,
  fileBytes: 30 * 1024 * 1024,
  files: 5000,
  /** Through an AI tool: text in a chat, so much smaller */
  aiTotalBytes: 1024 * 1024,
  aiFiles: 200,
};

/** Never part of an app's source: dependencies, version control, OS junk. */
const SKIP_DIR = /(^|\/)(node_modules|\.git|\.svn|\.hg|__MACOSX|\.next|\.nuxt|\.venv|venv|__pycache__|\.idea|\.vscode)(\/|$)/;
const SKIP_FILE = /(^|\/)(\.DS_Store|Thumbs\.db|desktop\.ini)$/i;
/** Secrets files stay out of the build (values belong in Variables); examples are kept, they hold no secrets. */
const ENV_FILE = /(^|\/)\.env(\.[\w.-]+)?$/;
const ENV_EXAMPLE = /(^|\/)\.env\.(example|sample|template)$/;

/** A safe relative path, or null if it must not be used. */
export function safePath(raw: string): string | null {
  const p = raw.replace(/\\/g, '/').replace(/^\.\//, '');
  if (!p || p.startsWith('/') || /^[a-zA-Z]:/.test(p) || p.includes('\0') || p.length > 240) return null;
  const parts = p.split('/').filter((s) => s !== '' && s !== '.');
  if (!parts.length || parts.some((s) => s === '..')) return null;
  if (!parts.every((s) => /^[\w .@()+,=~#$%&!'\[\]{}^-]+$/u.test(s) && s.length <= 120)) return null;
  return parts.join('/');
}

export type Cleaned = { files: BundleFile[]; skipped: { secrets: string[]; unsafe: number; junk: number } };

/** Normalises, filters and caps a set of files. A single wrapping folder (my-site/…) is removed. */
export function cleanFiles(input: BundleFile[], limits: { totalBytes: number; fileBytes: number; files: number } = LIMITS): Cleaned {
  const skipped = { secrets: [] as string[], unsafe: 0, junk: 0 };
  const seen = new Map<string, BundleFile>();
  for (const f of input) {
    const p = safePath(f.path);
    if (!p) { skipped.unsafe++; continue; }
    if (SKIP_DIR.test(p) || SKIP_FILE.test(p)) { skipped.junk++; continue; }
    if (ENV_FILE.test(p) && !ENV_EXAMPLE.test(p)) { skipped.secrets.push(p); continue; }
    if (f.data.length > limits.fileBytes) throw new BundleError(`${p} is larger than ${Math.round(limits.fileBytes / 1048576)} MB.`);
    seen.set(p, { path: p, data: f.data });
  }
  let files = [...seen.values()];
  // my-site/index.html, my-site/css/… → index.html, css/…
  const roots = new Set(files.map((f) => f.path.split('/')[0]));
  if (files.length && roots.size === 1 && files.every((f) => f.path.includes('/'))) {
    const root = `${[...roots][0]}/`;
    files = files.map((f) => ({ path: f.path.slice(root.length), data: f.data }));
    skipped.secrets = skipped.secrets.map((p) => (p.startsWith(root) ? p.slice(root.length) : p));
  }
  if (!files.length) throw new BundleError('There are no usable files in that upload.');
  if (files.length > limits.files) throw new BundleError(`That’s ${files.length} files; the limit is ${limits.files}. Leave out dependencies and build output.`);
  const total = files.reduce((n, f) => n + f.data.length, 0);
  if (total > limits.totalBytes) throw new BundleError(`The files add up to ${Math.round(total / 1048576)} MB; the limit is ${Math.round(limits.totalBytes / 1048576)} MB.`);
  files.sort((a, b) => a.path.localeCompare(b.path));
  return { files, skipped };
}

/** Reads a zip without unpacking more than the limits allow (sizes are checked from the zip's index first). */
export function readZip(zip: Buffer): BundleFile[] {
  if (zip.length > LIMITS.zipBytes) throw new BundleError(`The zip is larger than ${Math.round(LIMITS.zipBytes / 1048576)} MB.`);
  if (zip.length < 22 || zip.readUInt32LE(0) !== 0x04034b50) throw new BundleError('That isn’t a zip file. Zip your project folder and upload the .zip.');
  let total = 0;
  let count = 0;
  let out: Record<string, Uint8Array>;
  try {
    out = unzipSync(new Uint8Array(zip), {
      filter: (f) => {
        if (f.name.endsWith('/')) return false; // folders
        const p = safePath(f.name);
        if (!p || SKIP_DIR.test(p) || SKIP_FILE.test(p)) return false; // never unpacked
        if (f.originalSize > LIMITS.fileBytes) throw new BundleError(`${p} is larger than ${Math.round(LIMITS.fileBytes / 1048576)} MB.`);
        total += f.originalSize;
        if (++count > LIMITS.files * 2 || total > LIMITS.totalBytes) throw new BundleError('That zip unpacks to more than the limit. Leave out dependencies and build output.');
        return true;
      },
    });
  } catch (err) {
    if (err instanceof BundleError) throw err;
    throw new BundleError('We couldn’t read that zip file. Create it again and upload it once more.');
  }
  return Object.entries(out).map(([path, data]) => ({ path, data: Buffer.from(data) }));
}

/** What framework detection needs: does a file exist, and what does it say. */
export function filesView(files: BundleFile[]) {
  const map = new Map(files.map((f) => [f.path, f.data]));
  return {
    has: (path: string) => map.has(path.replace(/^\//, '')),
    read: (path: string) => { const d = map.get(path.replace(/^\//, '')); return d && d.length <= 512 * 1024 ? d.toString('utf8') : null; },
  };
}

/* ---------------- tar.gz (ustar) ---------------- */

function header(path: string, size: number, type: '0' | '5') {
  let name = path;
  let prefix = '';
  if (Buffer.byteLength(name) > 100) {
    // ustar: up to 155 bytes of leading folders in `prefix`, the rest in `name`
    const cut = name.lastIndexOf('/', Math.min(name.length - 1, 155));
    prefix = name.slice(0, cut);
    name = name.slice(cut + 1);
    if (cut < 0 || Buffer.byteLength(prefix) > 155 || Buffer.byteLength(name) > 100) throw new BundleError(`This path is too long: ${path}`);
  }
  const h = Buffer.alloc(512);
  const put = (s: string, at: number, len: number) => h.write(s, at, len, 'utf8');
  const oct = (n: number, at: number, len: number) => put(n.toString(8).padStart(len - 1, '0') + '\0', at, len);
  put(name, 0, 100);
  oct(type === '5' ? 0o755 : 0o644, 100, 8);
  oct(0, 108, 8); oct(0, 116, 8);
  oct(size, 124, 12);
  oct(0, 136, 12); // fixed time: the same files always make the same archive
  put('        ', 148, 8);
  put(type, 156, 1);
  put('ustar\0', 257, 6); put('00', 263, 2);
  put(prefix, 345, 155);
  let sum = 0;
  for (const byte of h) sum += byte;
  put(sum.toString(8).padStart(6, '0') + '\0 ', 148, 8);
  return h;
}

/** Our own archive of the cleaned files: plain files and folders only, readable by everyone, owned by root. */
export function tarGz(files: BundleFile[]): Buffer {
  const parts: Buffer[] = [];
  const dirs = new Set<string>();
  for (const f of files) {
    const segs = f.path.split('/');
    for (let i = 1; i < segs.length; i++) {
      const dir = segs.slice(0, i).join('/');
      if (!dirs.has(dir)) { dirs.add(dir); parts.push(header(`${dir}/`, 0, '5')); }
    }
    parts.push(header(f.path, f.data.length, '0'), f.data, Buffer.alloc((512 - (f.data.length % 512)) % 512));
  }
  parts.push(Buffer.alloc(1024));
  return zlib.gzipSync(Buffer.concat(parts), { level: 6 });
}

export const sha256 = (b: Buffer) => crypto.createHash('sha256').update(b).digest('hex');

/* ---------------- Signed download link (for the build server only) ---------------- */

const key = (secret: string) => crypto.createHash('sha256').update(`launchpad-bundle:${secret}`).digest();
const sign = (secret: string, id: number, exp: number) => crypto.createHmac('sha256', key(secret)).update(`${id}.${exp}`).digest('base64url');

/** A link that lets the build server fetch one bundle for a short time. */
export function bundlePath(secret: string, id: number, now = Date.now(), ttlMs = 3 * 60 * 60 * 1000) {
  const exp = now + ttlMs;
  return `/api/launchpad/bundles/${id}?exp=${exp}&sig=${sign(secret, id, exp)}`;
}
export function bundleLinkValid(secret: string, id: number, exp: string | null, sig: string | null, now = Date.now()) {
  if (!secret || !exp || !sig || !/^\d+$/.test(exp) || Number(exp) < now) return false;
  const expected = sign(secret, id, Number(exp));
  return sig.length === expected.length && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
}
