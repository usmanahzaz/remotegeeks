/**
 * Images Geekie makes with OpenAI (lib/build/images.ts) against a fake OpenAI: logos come back transparent, pictures
 * in the chosen shape, both saved on our disk under an unguessable name, and each image's cost is worked out from the
 * usage OpenAI returns. Refusals and errors turn into short messages for the AI. Temporary folder; no network.
 * Run: npm run test:build
 */
import { test, after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';

const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'rg-images-'));
const realFetch = globalThis.fetch;
const bodies: Record<string, unknown>[] = [];
let reply: () => Response;
let images: typeof import('@/lib/build/images');

const png = (await sharp({ create: { width: 1024, height: 1024, channels: 4, background: { r: 200, g: 30, b: 40, alpha: 0 } } }).png().toBuffer()).toString('base64');
const usage = { input_tokens: 60, output_tokens: 1056, input_tokens_details: { text_tokens: 60, image_tokens: 0 } };
const ok = () => new Response(JSON.stringify({ data: [{ b64_json: png }], usage }), { headers: { 'Content-Type': 'application/json' } });

before(async () => {
  process.env.BUILD_IMAGES_DIR = tmp;
  process.env.OPENAI_API_KEY = 'test-key';
  globalThis.fetch = (async (_url: string | URL | Request, init?: RequestInit) => {
    bodies.push(JSON.parse(String(init?.body ?? '{}')));
    return reply();
  }) as typeof fetch;
  images = await import('@/lib/build/images');
});

after(async () => {
  globalThis.fetch = realFetch;
  delete process.env.BUILD_IMAGES_DIR;
  await fs.rm(tmp, { recursive: true, force: true });
});

test('a logo is transparent, square, saved on our disk, and costed from the usage', async () => {
  reply = ok;
  const logo = await images.generateImage('logo', { name: 'Fade Lab', prompt: 'a minimal scissors mark, black and red' });
  const sent = bodies.at(-1)!;
  assert.equal(sent.model, images.IMAGE_MODEL);
  assert.equal(sent.background, 'transparent');
  assert.equal(sent.size, '1024x1024');
  assert.match(String(sent.prompt), /"Fade Lab"/);
  const name = logo.url.split('/').pop()!;
  assert.ok(images.isGeneratedName(name), 'served under an unguessable name');
  const meta = await sharp(await fs.readFile(images.generatedPath(name))).metadata();
  assert.equal(meta.format, 'webp');
  assert.equal(meta.hasAlpha, true);
  assert.equal(meta.width, 512);
  assert.equal(logo.costMicros, 60 * 5 + 1056 * 30, 'cost from OpenAI’s usage: $0.0320');
});

test('a picture uses the chosen shape and an opaque background', async () => {
  reply = ok;
  await images.generateImage('image', { prompt: 'a watercolour illustration of a barber chair', shape: 'portrait' });
  const sent = bodies.at(-1)!;
  assert.equal(sent.size, '1024x1536');
  assert.equal(sent.background, 'opaque');
});

test('refusals and errors become short messages', async () => {
  reply = () => new Response(JSON.stringify({ error: { code: 'moderation_blocked', message: 'blocked by safety system' } }), { status: 400 });
  await assert.rejects(images.generateImage('image', { prompt: 'something' }), /safety check/);
  reply = () => new Response('{}', { status: 429 });
  await assert.rejects(images.generateImage('image', { prompt: 'something' }), /busy/);
  await assert.rejects(images.generateImage('image', { prompt: ' ' }), /Describe/);
});

test('only well-formed generated names are served', () => {
  assert.equal(images.isGeneratedName('g-0123456789abcdef01234567.webp'), true);
  assert.equal(images.isGeneratedName('g-../../etc.webp'), false);
  assert.equal(images.isGeneratedName('123-1280.webp'), false);
});
