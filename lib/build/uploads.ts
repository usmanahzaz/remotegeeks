import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { SITE_URL } from '@/lib/resources/site';
import { imagesDir } from './photos';

/**
 * Photos and videos customers add in the builder (the + button), for Geekie to use on their site.
 * Kept on the app volume next to Geekie's other images (media/build-images/up) and served from the same address,
 * /api/build/img/u-<id>.webp (photos) and /api/build/img/v-<id>.mp4|webm (videos). Names are random, so a file is only
 * found by someone given its address.
 * Uploads are untrusted: every photo is decoded and saved again as WebP (which drops anything hidden in the file, like
 * location data), and a video is kept only if its first bytes really are an MP4 or WebM file.
 */

export const MAX_PHOTO_BYTES = 15 * 1024 * 1024;
export const MAX_VIDEO_BYTES = 40 * 1024 * 1024;
export const MAX_FILES = 6;
const PHOTO_EDGE = 1920;

import type { Upload } from './files-note';

export type { Upload } from './files-note';
export { filesNote } from './files-note';

const PHOTO = /^u-[a-f0-9]{24}\.webp$/;
const VIDEO = /^v-[a-f0-9]{24}\.(mp4|webm)$/;
export const isUploadName = (name: string) => PHOTO.test(name) || VIDEO.test(name);
export const uploadPath = (name: string) => path.join(imagesDir(), 'up', name);
const metaPath = (name: string) => path.join(imagesDir(), 'up', `${name}.json`);
export const uploadUrl = (name: string) => `${SITE_URL}/api/build/img/${name}`;

export class UploadError extends Error {}

/** What a video's first bytes say it is: MP4 (an "ftyp" box) or WebM (EBML header), else null. */
export function videoKind(head: Uint8Array): 'mp4' | 'webm' | null {
  if (head.length >= 12 && head[4] === 0x66 && head[5] === 0x74 && head[6] === 0x79 && head[7] === 0x70) return 'mp4';
  if (head.length >= 4 && head[0] === 0x1a && head[1] === 0x45 && head[2] === 0xdf && head[3] === 0xa3) return 'webm';
  return null;
}

const cleanLabel = (s: string) => s.replace(/\.[a-z0-9]{2,5}$/i, '').replace(/[^\p{L}\p{N} _-]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) || 'file';

/** Saves one uploaded file. Throws UploadError with a message for the customer when it can't be used. */
export async function saveUpload(file: File): Promise<Upload> {
  const label = cleanLabel(file.name || 'file');
  const bytes = new Uint8Array(await file.arrayBuffer());
  const id = crypto.randomBytes(12).toString('hex');
  await fs.mkdir(path.join(imagesDir(), 'up'), { recursive: true });

  const video = videoKind(bytes.subarray(0, 16));
  if (video) {
    if (bytes.length > MAX_VIDEO_BYTES) throw new UploadError(`“${label}” is over 40 MB. Use a shorter or smaller video.`);
    const name = `v-${id}.${video}`;
    await fs.writeFile(uploadPath(name), bytes);
    const meta: Upload = { name, url: uploadUrl(name), kind: 'video', width: null, height: null, label };
    await fs.writeFile(metaPath(name), JSON.stringify(meta));
    return meta;
  }

  if (bytes.length > MAX_PHOTO_BYTES) throw new UploadError(`“${label}” is over 15 MB. Use a smaller photo.`);
  let out: { data: Buffer; info: { width: number; height: number } };
  try {
    out = await sharp(bytes, { limitInputPixels: 80_000_000 }).rotate().resize({ width: PHOTO_EDGE, height: PHOTO_EDGE, fit: 'inside', withoutEnlargement: true }).webp({ quality: 80 }).toBuffer({ resolveWithObject: true });
  } catch {
    throw new UploadError(`“${label}” isn’t a photo or video we can use. Try a JPG, PNG, WebP, MP4 or WebM file.`);
  }
  const name = `u-${id}.webp`;
  await fs.writeFile(uploadPath(name), out.data);
  const meta: Upload = { name, url: uploadUrl(name), kind: 'photo', width: out.info.width, height: out.info.height, label };
  await fs.writeFile(metaPath(name), JSON.stringify(meta));
  return meta;
}

/** A saved upload's details, or null when there's no such file. */
export async function readUpload(name: string): Promise<Upload | null> {
  if (!isUploadName(name)) return null;
  try { return JSON.parse(await fs.readFile(metaPath(name), 'utf8')) as Upload; } catch { return null; }
}
