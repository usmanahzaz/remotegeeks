import fs from 'node:fs/promises';
import { generatedPath, isGeneratedName } from '@/lib/build/images';
import { photoFile, PHOTO_SIZES, type PhotoSize } from '@/lib/build/photos';

/**
 * Photos used in Geekie sites: /api/build/img/<pixabay id>-<640|1280>.webp. Downloaded from Pixabay the first time a
 * page asks (Pixabay doesn't allow hotlinking), then served from our disk with a long cache. Only photos Geekie was
 * shown in a search are fetched; anything else is a 404. Images Geekie made itself (logos and the like, images.ts)
 * are /api/build/img/g-<id>.webp, served from disk.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ name: string }> }) {
  const name = (await params).name;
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

const notFound = () => new Response('Not found', { status: 404, headers: { 'Content-Type': 'text/plain', 'Cache-Control': 'public, max-age=300' } });
