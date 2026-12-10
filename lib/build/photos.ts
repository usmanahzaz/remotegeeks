import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { SITE_URL } from '@/lib/resources/site';

/**
 * Real photos for Geekie sites, from Pixabay's free API (https://pixabay.com/api/docs/).
 *
 * Pixabay's rules, and how we keep them:
 * - Image links from the API expire after 24 hours and may not be hotlinked: each photo a site uses is downloaded once
 *   to our own disk (the app volume, media/build-images) and served from our address, /api/build/img/<id>-<size>.webp.
 * - Search results must be cached for 24 hours: searches are kept on disk for a day.
 * - Only photos the AI was shown in a search can be fetched through our address, and only when a page asks for one, so
 *   we never mass-download.
 * The key (PIXABAY_API_KEY) is set in Railway; without it Geekie doesn't get the photo tool.
 */

const API = 'https://pixabay.com/api/';
/** On the app volume in production (/app/media). BUILD_IMAGES_DIR overrides it (tests). */
export const imagesDir = () => process.env.BUILD_IMAGES_DIR || path.join(process.cwd(), 'media', 'build-images');
const DAY = 24 * 60 * 60 * 1000;
export const PHOTO_SIZES = [640, 1280] as const;
export type PhotoSize = (typeof PHOTO_SIZES)[number];

export const photosEnabled = () => !!process.env.PIXABAY_API_KEY?.trim();

type Hit = { id: number; largeImageURL: string; imageWidth: number; imageHeight: number; tags: string; user: string; pageURL: string };
type Meta = { id: number; large: string; at: number; tags: string; user: string; page: string; w: number; h: number };
export type Photo = { id: number; url: string; small: string; width: number; height: number; orientation: 'landscape' | 'portrait' | 'square'; about: string };

const metaPath = (id: number) => path.join(imagesDir(), 'meta', `${id}.json`);
const filePath = (id: number, size: PhotoSize) => path.join(imagesDir(), `${id}-${size}.webp`);
export const photoUrl = (id: number, size: PhotoSize) => `${SITE_URL}/api/build/img/${id}-${size}.webp`;

async function readJson<T>(file: string): Promise<T | null> {
  try { return JSON.parse(await fs.readFile(file, 'utf8')) as T; } catch { return null; }
}
async function writeJson(file: string, data: unknown) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, JSON.stringify(data));
}

async function pixabay(params: Record<string, string>): Promise<Hit[]> {
  const key = process.env.PIXABAY_API_KEY?.trim();
  if (!key) throw new PhotoError('Photo search isn’t set up.');
  const qs = new URLSearchParams({ key, image_type: 'photo', safesearch: 'true', ...params });
  const res = await fetch(`${API}?${qs}`, { signal: AbortSignal.timeout(12_000) });
  if (res.status === 429) throw new PhotoError('Photo search is busy. Try again in a minute, or use fewer searches.');
  if (!res.ok) throw new PhotoError('Photo search didn’t work just now.');
  const json = (await res.json()) as { hits?: Hit[] };
  return json.hits ?? [];
}

export class PhotoError extends Error {}

function toPhoto(m: Meta): Photo {
  const r = m.w / Math.max(1, m.h);
  return {
    id: m.id,
    url: photoUrl(m.id, 1280),
    small: photoUrl(m.id, 640),
    width: m.w,
    height: m.h,
    orientation: r > 1.15 ? 'landscape' : r < 0.87 ? 'portrait' : 'square',
    about: [...new Set(m.tags.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean))].slice(0, 8).join(', '),
  };
}

/** Search free photos. Returns up to `count` photos the site can use straight away (our own addresses). */
export async function searchPhotos(query: string, opts: { orientation?: 'horizontal' | 'vertical' | 'any'; count?: number } = {}): Promise<Photo[]> {
  const q = query.replace(/\s+/g, ' ').trim().slice(0, 100);
  if (!q) throw new PhotoError('Say what the photo should show.');
  const orientation = opts.orientation === 'horizontal' || opts.orientation === 'vertical' ? opts.orientation : 'all';
  const count = Math.min(8, Math.max(1, opts.count ?? 6));
  const cacheFile = path.join(imagesDir(), 'search', `${crypto.createHash('sha1').update(`${q.toLowerCase()}|${orientation}`).digest('hex')}.json`);

  const cached = await readJson<{ at: number; metas: Meta[] }>(cacheFile);
  let metas: Meta[];
  if (cached && Date.now() - cached.at < DAY) metas = cached.metas;
  else {
    const hits = await pixabay({ q, orientation, per_page: '20', min_width: '1200', order: 'popular' });
    const at = Date.now();
    metas = hits.map((h) => ({ id: h.id, large: h.largeImageURL, at, tags: h.tags, user: h.user, page: h.pageURL, w: h.imageWidth, h: h.imageHeight }));
    await writeJson(cacheFile, { at, metas });
    // Remember each photo, so our address can fetch it later (and only these)
    await Promise.all(metas.map((m) => writeJson(metaPath(m.id), m)));
  }
  return metas.slice(0, count).map(toPhoto);
}

const inFlight = new Map<string, Promise<Buffer | null>>();

/** The photo's file at one size, downloading it from Pixabay the first time a page asks. Null if we never offered it. */
export function photoFile(id: number, size: PhotoSize): Promise<Buffer | null> {
  const k = `${id}-${size}`;
  const running = inFlight.get(k);
  if (running) return running;
  const p = load(id, size).finally(() => inFlight.delete(k));
  inFlight.set(k, p);
  return p;
}

async function load(id: number, size: PhotoSize): Promise<Buffer | null> {
  try { return await fs.readFile(filePath(id, size)); } catch { /* not downloaded yet */ }
  let meta = await readJson<Meta>(metaPath(id));
  if (!meta) return null;
  // Pixabay's links last a day: look the photo up again for a fresh one
  if (Date.now() - meta.at > DAY - 60 * 60 * 1000) {
    const [h] = await pixabay({ id: String(id) });
    if (!h) return null;
    meta = { ...meta, large: h.largeImageURL, at: Date.now() };
    await writeJson(metaPath(id), meta);
  }
  if (!/^https:\/\/([a-z0-9-]+\.)*pixabay\.com\//.test(meta.large)) return null;
  const res = await fetch(meta.large, { signal: AbortSignal.timeout(20_000) });
  if (!res.ok || !(res.headers.get('content-type') ?? '').startsWith('image/')) return null;
  const original = Buffer.from(await res.arrayBuffer());
  if (original.length > 15 * 1024 * 1024) return null;
  await fs.mkdir(imagesDir(), { recursive: true });
  let wanted: Buffer | null = null;
  for (const s of PHOTO_SIZES) {
    const out = await sharp(original).rotate().resize({ width: s, height: s, fit: 'inside', withoutEnlargement: true }).webp({ quality: s > 1000 ? 78 : 76 }).toBuffer();
    await fs.writeFile(filePath(id, s), out);
    if (s === size) wanted = out;
  }
  return wanted;
}
