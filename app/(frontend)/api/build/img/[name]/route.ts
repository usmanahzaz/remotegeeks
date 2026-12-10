import fs from 'node:fs/promises';
import { generatedPath, isGeneratedName } from '@/lib/build/images';
import { photoFile, PHOTO_SIZES, type PhotoSize } from '@/lib/build/photos';
import { isUploadName, uploadPath } from '@/lib/build/uploads';

/**
 * Photos used in Geekie sites: /api/build/img/<pixabay id>-<640|1280>.webp. Downloaded from Pixabay the first time a
 * page asks (Pixabay doesn't allow hotlinking), then served from our disk with a long cache. Only photos Geekie was
 * shown in a search are fetched; anything else is a 404. Images Geekie made itself (logos and the like, images.ts)
 * are /api/build/img/g-<id>.webp, served from disk. Photos and videos customers added in the builder (uploads.ts) are
 * u-<id>.webp and v-<id>.mp4|webm; videos answer Range requests so browsers can seek.
 */
export async function GET(req: Request, { params }: { params: Promise<{ name: string }> }) {
  const name = (await params).name;
  if (isUploadName(name)) {
    const file = await fs.readFile(uploadPath(name)).catch(() => null);
    if (!file) return notFound();
    if (name.startsWith('u-')) return image(file);
    return video(file, name.endsWith('.webm') ? 'video/webm' : 'video/mp4', req.headers.get('range'));
  }
  if (isGeneratedName(name)) {
    const file = await fs.readFile(generatedPath(name)).catch(() => null);
    return file ? image(file) : notFound();
  }
  const m = /^(\d{1,12})-(\d{3,4})\.webp$/.exec(name);
  const size = m ? (Number(m[2]) as PhotoSize) : null;
  if (!m || !size || !PHOTO_SIZES.includes(size)) return notFound();
  let file: Buffer | null = null;
  try { file = await photoFile(Number(m[1]), size); } catch (err) { console.warn('[build] photo failed', m[1], err instanceof Error ? err.message : err); }
  if (!file) return notFound();
  return image(file);
}

const image = (file: Buffer) =>
  new Response(new Uint8Array(file), {
    headers: {
      'Content-Type': 'image/webp',
      'Cache-Control': 'public, max-age=31536000, immutable',
      'Access-Control-Allow-Origin': '*',
      'Cross-Origin-Resource-Policy': 'cross-origin',
      'X-Robots-Tag': 'noindex',
    },
  });

const SHARED = { 'Access-Control-Allow-Origin': '*', 'Cross-Origin-Resource-Policy': 'cross-origin', 'X-Robots-Tag': 'noindex', 'X-Content-Type-Options': 'nosniff' };

function video(file: Buffer, type: string, range: string | null) {
  const headers = { ...SHARED, 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Cache-Control': 'public, max-age=31536000, immutable' };
  const m = range ? /^bytes=(\d*)-(\d*)$/.exec(range.trim()) : null;
  if (!m || (!m[1] && !m[2])) return new Response(new Uint8Array(file), { headers: { ...headers, 'Content-Length': String(file.length) } });
  const size = file.length;
  let start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
  let end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
  if (start >= size || start > end) return new Response(null, { status: 416, headers: { ...headers, 'Content-Range': `bytes */${size}` } });
  start = Math.max(0, start); end = Math.max(start, end);
  return new Response(new Uint8Array(file.subarray(start, end + 1)), { status: 206, headers: { ...headers, 'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': String(end - start + 1) } });
}

const notFound = () => new Response('Not found', { status: 404, headers: { 'Content-Type': 'text/plain', 'Cache-Control': 'public, max-age=300' } });
