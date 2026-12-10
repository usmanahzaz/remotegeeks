/**
 * Photos and videos added with the builder's + button: what's accepted, what's re-encoded, and how the files are
 * written into a message and read back for the chat. Uses a temporary folder for the files.
 * Run: npm run test:build
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';

let dir = '';
before(async () => { dir = await fs.mkdtemp(path.join(os.tmpdir(), 'rg-uploads-')); process.env.BUILD_IMAGES_DIR = dir; });
after(async () => { await fs.rm(dir, { recursive: true, force: true }); delete process.env.BUILD_IMAGES_DIR; });

const { saveUpload, readUpload, videoKind, isUploadName, UploadError } = await import('@/lib/build/uploads');
const { filesNote, splitFiles, FILES_MARK } = await import('@/lib/build/files-note');

test('a photo is saved again as WebP, at most 1920 wide, with its size noted', async () => {
  const png = await sharp({ create: { width: 3000, height: 1500, channels: 3, background: '#c49a74' } }).png().toBuffer();
  const up = await saveUpload(new File([new Uint8Array(png)], 'Our dining room.png', { type: 'image/png' }));
  assert.equal(up.kind, 'photo');
  assert.match(up.name, /^u-[a-f0-9]{24}\.webp$/);
  assert.equal(up.width, 1920);
  assert.equal(up.height, 960);
  assert.equal(up.label, 'Our dining room');
  const meta = await sharp(await fs.readFile(path.join(dir, 'up', up.name))).metadata();
  assert.equal(meta.format, 'webp');
  assert.deepEqual(await readUpload(up.name), up);
});

test('a file that is neither a photo nor a video is refused with a reason', async () => {
  await assert.rejects(saveUpload(new File([new TextEncoder().encode('<script>alert(1)</script>')], 'menu.html')), UploadError);
});

test('videos are recognised by their first bytes, not their name', () => {
  const mp4 = new Uint8Array([0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d]);
  const webm = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0, 0, 0, 0]);
  assert.equal(videoKind(mp4), 'mp4');
  assert.equal(videoKind(webm), 'webm');
  assert.equal(videoKind(new TextEncoder().encode('GIF89a......')), null);
});

test('only our own upload names are read', async () => {
  assert.equal(isUploadName('u-0123456789abcdef01234567.webp'), true);
  assert.equal(isUploadName('v-0123456789abcdef01234567.mp4'), true);
  assert.equal(isUploadName('../u-0123456789abcdef01234567.webp'), false);
  assert.equal(isUploadName('u-123.webp'), false);
  assert.equal(await readUpload('../../etc/passwd'), null);
});

test('files written into a message come back out for the chat', () => {
  const note = filesNote([
    { name: 'u-0123456789abcdef01234567.webp', url: 'https://remotegeeks.com/api/build/img/u-0123456789abcdef01234567.webp', kind: 'photo', width: 1600, height: 1067, label: 'Terrace' },
    { name: 'v-0123456789abcdef01234567.mp4', url: 'https://remotegeeks.com/api/build/img/v-0123456789abcdef01234567.mp4', kind: 'video', width: null, height: null, label: 'Kitchen' },
  ]);
  assert.ok(note.startsWith(FILES_MARK));
  const back = splitFiles(`Put these in the gallery${note}`);
  assert.equal(back.text, 'Put these in the gallery');
  assert.deepEqual(back.files.map((f) => [f.kind, f.label]), [['photo', 'Terrace'], ['video', 'Kitchen']]);
  assert.deepEqual(splitFiles('No files here'), { text: 'No files here', files: [] });
  assert.equal(filesNote([]), '');
});
