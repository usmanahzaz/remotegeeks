/**
 * Geekie's photos (lib/build/photos.ts) against a fake Pixabay: searches are cached for a day, a photo is downloaded
 * only when a page asks for it, stored at two sizes and served from our disk afterwards, and only photos that were
 * offered in a search can be fetched. Runs in a temporary folder; no network.
 * Run: npm run test:build
 */
import { test, after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';

const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'rg-photos-'));
const realFetch = globalThis.fetch;
const calls: string[] = [];
let photos: typeof import('@/lib/build/photos');

const big = await sharp({ create: { width: 2000, height: 1200, channels: 3, background: { r: 120, g: 90, b: 60 } } }).jpeg().toBuffer();
const hit = (id: number) => ({ id, largeImageURL: `https://pixabay.com/get/${id}_1280.jpg`, imageWidth: 4000, imageHeight: 2400, tags: 'barber, shop, chair', user: 'someone', pageURL: `https://pixabay.com/photos/x-${id}/` });

before(async () => {
  process.env.BUILD_IMAGES_DIR = tmp;
  process.env.PIXABAY_API_KEY = 'test-key';
  globalThis.fetch = (async (input: string | URL | Request) => {
    const url = String(input instanceof Request ? input.url : input);
    calls.push(url);
    if (url.startsWith('https://pixabay.com/api/')) {
      const q = new URL(url).searchParams;
      const hits = q.get('id') ? [hit(Number(q.get('id')))] : [hit(101), hit(102), hit(103)];
      return new Response(JSON.stringify({ total: hits.length, totalHits: hits.length, hits }), { headers: { 'Content-Type': 'application/json' } });
    }
    if (url.startsWith('https://pixabay.com/get/')) return new Response(new Uint8Array(big), { headers: { 'Content-Type': 'image/jpeg' } });
    return new Response('nope', { status: 404 });
  }) as typeof fetch;
  photos = await import('@/lib/build/photos');
});

after(async () => {
  globalThis.fetch = realFetch;
  delete process.env.BUILD_IMAGES_DIR;
  await fs.rm(tmp, { recursive: true, force: true });
});

test('a search returns our own addresses, and is cached for a day', async () => {
  const found = await photos.searchPhotos('barber shop interior', { orientation: 'horizontal' });
  assert.equal(found.length, 3);
  assert.match(found[0].url, /\/api\/build\/img\/101-1280\.webp$/);
  assert.match(found[0].small, /\/api\/build\/img\/101-640\.webp$/);
  assert.equal(found[0].orientation, 'landscape');
  assert.ok(!found.some((p) => JSON.stringify(p).includes('pixabay.com/get')), 'Pixabay links are never handed out');
  const before = calls.length;
  await photos.searchPhotos('Barber shop  interior', { orientation: 'horizontal' });
  assert.equal(calls.length, before, 'the same search within a day is served from the cache');
});

test('a photo is downloaded once, at two sizes, then served from disk', async () => {
  const downloadsBefore = calls.filter((u) => u.includes('/get/')).length;
  const large = await photos.photoFile(101, 1280);
  assert.ok(large);
  const meta = await sharp(large).metadata();
  assert.equal(meta.format, 'webp');
  assert.equal(meta.width, 1280);
  const small = await photos.photoFile(101, 640);
  assert.equal((await sharp(small!).metadata()).width, 640);
  assert.equal(calls.filter((u) => u.includes('/get/')).length, downloadsBefore + 1, 'one download makes both sizes');
  await photos.photoFile(101, 1280);
  assert.equal(calls.filter((u) => u.includes('/get/')).length, downloadsBefore + 1, 'later requests come from disk');
});

test('photos never offered in a search are not fetched', async () => {
  const before = calls.length;
  assert.equal(await photos.photoFile(999999, 1280), null);
  assert.equal(calls.length, before);
});

test('without a key there is no photo tool', () => {
  const key = process.env.PIXABAY_API_KEY;
  delete process.env.PIXABAY_API_KEY;
  assert.equal(photos.photosEnabled(), false);
  process.env.PIXABAY_API_KEY = key;
  assert.equal(photos.photosEnabled(), true);
});
