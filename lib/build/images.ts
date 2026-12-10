import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { SITE_URL } from '@/lib/resources/site';
import { imagesDir } from './photos';

/**
 * Images Geekie makes with OpenAI's image model: the site's logo, and the occasional image no stock photo can show
 * (an illustration, a specific product scene). Real photos come from Pixabay (photos.ts); this is the costly path,
 * so the builder limits it per message and counts every image's exact cost (from the token usage OpenAI returns) in
 * the message's AI spend, which the customer's allowance and the daily budget already cap.
 * Images are saved once on the app volume (media/build-images/gen) and served from /api/build/img/g-<id>.webp.
 * The key (OPENAI_API_KEY) is set in Railway; without it Geekie doesn't get these tools.
 */

export const IMAGE_MODEL = 'gpt-image-2.6-flare';
/** OpenAI's prices for the model, in dollars per million tokens = micro-dollars per token */
const RATE = { textIn: 5, imageIn: 8, out: 30 };
/** What one image is assumed to cost before it's made (medium quality is ~$0.03–0.05), to check there's room */
export const IMAGE_ESTIMATE_MICROS = 60_000;
const SHAPES = { square: '1024x1024', landscape: '1536x1024', portrait: '1024x1536' } as const;
export type Shape = keyof typeof SHAPES;
export type Generated = { url: string; width: number; height: number; costMicros: number };

export const imagesEnabled = () => !!process.env.OPENAI_API_KEY?.trim();
export class ImageError extends Error {}

const NAME = /^g-[a-f0-9]{24}\.webp$/;
export const isGeneratedName = (name: string) => NAME.test(name);
export const generatedPath = (name: string) => path.join(imagesDir(), 'gen', name);

type ImageUsage = { input_tokens?: number; output_tokens?: number; input_tokens_details?: { text_tokens?: number; image_tokens?: number } };

/** The exact cost of one generation, from the usage OpenAI returns. */
export function imageCostMicros(u: ImageUsage | undefined): number {
  if (!u) return IMAGE_ESTIMATE_MICROS;
  const text = u.input_tokens_details?.text_tokens ?? u.input_tokens ?? 0;
  const image = u.input_tokens_details?.image_tokens ?? 0;
  return Math.round(text * RATE.textIn + image * RATE.imageIn + (u.output_tokens ?? 0) * RATE.out);
}

const logoPrompt = (name: string, brief: string) =>
  `A professional logo for "${name}". ${brief}. Clean modern vector style, flat colours, simple bold shapes, crisp edges, ` +
  `centred with generous empty space around it, transparent background. Show only the logo: no mockup, no scene, no shadow, no extra text beyond the name.`;

/** Make one image. kind 'logo' gives a transparent square logo; 'image' an opaque picture in the chosen shape. */
export async function generateImage(kind: 'logo' | 'image', input: { prompt: string; name?: string; shape?: Shape }): Promise<Generated> {
  const key = process.env.OPENAI_API_KEY?.trim();
  if (!key) throw new ImageError('Image generation isn’t set up.');
  const brief = input.prompt.replace(/\s+/g, ' ').trim().slice(0, 1200);
  if (brief.length < 3) throw new ImageError('Describe the image.');
  const logo = kind === 'logo';
  const body = {
    model: IMAGE_MODEL,
    prompt: logo ? logoPrompt((input.name ?? '').slice(0, 80) || 'the business', brief) : brief,
    size: logo ? SHAPES.square : SHAPES[input.shape ?? 'landscape'],
    quality: 'medium',
    background: logo ? 'transparent' : 'opaque',
    output_format: logo ? 'png' : 'jpeg',
    ...(logo ? {} : { output_compression: 90 }),
    n: 1,
    moderation: 'auto',
  };
  let res: Response;
  try {
    res = await fetch('https://api.openai.com/v1/images/generations', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(150_000),
    });
  } catch {
    throw new ImageError('Image generation took too long. Use a photo from find_photos instead.');
  }
  const json = (await res.json().catch(() => ({}))) as { data?: { b64_json?: string }[]; usage?: ImageUsage; error?: { code?: string; message?: string } };
  if (!res.ok) {
    console.warn('[build] image generation failed', res.status, json.error?.code ?? '', (json.error?.message ?? '').slice(0, 200));
    if (json.error?.code === 'moderation_blocked' || /safety|moderation/i.test(json.error?.message ?? '')) throw new ImageError('That image was refused by the safety check. Describe something else.');
    if (res.status === 429) throw new ImageError('Image generation is busy right now. Use a photo from find_photos instead.');
    throw new ImageError('Image generation didn’t work just now. Use a photo from find_photos instead.');
  }
  const b64 = json.data?.[0]?.b64_json;
  if (!b64) throw new ImageError('Image generation didn’t return an image.');
  const width = logo ? 512 : 1600;
  const out = await sharp(Buffer.from(b64, 'base64'))
    .resize({ width, height: width, fit: 'inside', withoutEnlargement: true })
    .webp(logo ? { quality: 90, alphaQuality: 100 } : { quality: 80 })
    .toBuffer({ resolveWithObject: true });
  const name = `g-${crypto.randomBytes(12).toString('hex')}.webp`;
  await fs.mkdir(path.dirname(generatedPath(name)), { recursive: true });
  await fs.writeFile(generatedPath(name), out.data);
  return { url: `${SITE_URL}/api/build/img/${name}`, width: out.info.width, height: out.info.height, costMicros: imageCostMicros(json.usage) };
}
