/**
 * Builds Payload admin fields from the content files in /content.
 *
 * The content files are the single source of truth for the *shape* of each page:
 * this module walks a page's default content and generates matching fields
 * (text, textarea, checkbox, select, upload, array, group), so the admin form
 * always matches what the components render. It also converts data both ways:
 *   toCms   – content value  → Payload document (used by the seed script)
 *   fromCms – Payload document → content value (used when pages render)
 */
import type { Field, Tab } from 'payload';
import { ICON_NAMES } from '@/lib/icon-names';

/* ---------------- Shape inference ---------------- */

type Shape =
  | { kind: 'text'; long: boolean }
  | { kind: 'number' }
  | { kind: 'boolean' }
  | { kind: 'select'; options: string[] }
  | { kind: 'image' }
  | { kind: 'stringList'; long: boolean }
  | { kind: 'list'; item: ObjectShape }
  | { kind: 'object'; shape: ObjectShape }
  | { kind: 'json' };

type ObjectShape = Record<string, Shape>;

/** Fields whose values come from a fixed set; options are collected from the defaults. */
const ENUM_KEYS = new Set(['tone', 'kind', 'type', 'category']);
const isImagePath = (v: unknown) => typeof v === 'string' && /^\/images\/.+\.(png|jpe?g|webp|svg|gif)$/i.test(v);
const isPlainObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const LONG = 70;

function inferValue(key: string, values: unknown[]): Shape {
  const present = values.filter((v) => v !== undefined && v !== null);
  if (present.length === 0) return { kind: 'text', long: false };
  const first = present[0];

  if (key === 'icon' && present.every((v) => typeof v === 'string')) return { kind: 'select', options: [...ICON_NAMES] };
  if (present.every(isImagePath)) return { kind: 'image' };
  if (ENUM_KEYS.has(key) && present.every((v) => typeof v === 'string')) {
    return { kind: 'select', options: [...new Set(present as string[])] };
  }
  if (present.every((v) => typeof v === 'string')) {
    return { kind: 'text', long: (present as string[]).some((v) => v.length > LONG || v.includes('\n')) };
  }
  if (present.every((v) => typeof v === 'number')) return { kind: 'number' };
  if (present.every((v) => typeof v === 'boolean')) return { kind: 'boolean' };

  if (present.every(Array.isArray)) {
    const items = (present as unknown[][]).flat();
    if (items.length === 0) return { kind: 'stringList', long: false };
    if (items.every((v) => typeof v === 'string')) {
      return { kind: 'stringList', long: (items as string[]).some((v) => v.length > LONG) };
    }
    if (items.every(isPlainObject)) return { kind: 'list', item: inferObject(items as Record<string, unknown>[]) };
    return { kind: 'json' }; // nested arrays / mixed tokens (e.g. code lines)
  }
  if (present.every(isPlainObject)) return { kind: 'object', shape: inferObject(present as Record<string, unknown>[]) };
  void first;
  return { kind: 'json' };
}

/** Merge every sample's keys so union-shaped items (e.g. doc blocks) get all their fields. */
function inferObject(samples: Record<string, unknown>[]): ObjectShape {
  const keys = [...new Set(samples.flatMap((s) => Object.keys(s)))];
  const shape: ObjectShape = {};
  for (const k of keys) shape[k] = inferValue(k, samples.map((s) => s[k]));
  return shape;
}

/* ---------------- Payload field generation ---------------- */

const ACRONYMS: Record<string, string> = { ai: 'AI', faq: 'FAQ', cta: 'CTA', ssl: 'SSL', url: 'URL', href: 'Link', toc: 'Contents', seo: 'SEO', api: 'API', cpanel: 'cPanel', src: 'Image file', alt: 'Alt text' };
const label = (key: string) =>
  key
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .split(/[\s_-]+/)
    .map((w, i) => ACRONYMS[w.toLowerCase()] ?? (i === 0 ? w.charAt(0).toUpperCase() + w.slice(1) : w.toLowerCase()))
    .join(' ');

/** Payload reserves `id` inside arrays, so content keys named `id` are stored as `anchorId`. */
const RESERVED: Record<string, string> = { id: 'anchorId' };
const dbKey = (k: string) => RESERVED[k] ?? k;
const contentKey = (k: string) => Object.entries(RESERVED).find(([, v]) => v === k)?.[0] ?? k;

function toField(key: string, shape: Shape): Field {
  const name = dbKey(key);
  const base = { name, label: label(key) };
  switch (shape.kind) {
    case 'text':
      return shape.long ? { ...base, type: 'textarea' } : { ...base, type: 'text' };
    case 'number':
      return { ...base, type: 'number' };
    case 'boolean':
      return { ...base, type: 'checkbox' };
    case 'select':
      return { ...base, type: 'select', options: shape.options.map((o) => ({ label: label(o), value: o })) };
    case 'image':
      return { ...base, type: 'upload', relationTo: 'media' };
    case 'stringList':
      return {
        ...base,
        type: 'array',
        admin: { initCollapsed: false },
        fields: [shape.long ? { name: 'value', label: 'Text', type: 'textarea' } : { name: 'value', label: 'Text', type: 'text' }],
      };
    case 'list':
      return { ...base, type: 'array', admin: { initCollapsed: true }, fields: toFields(shape.item) };
    case 'object':
      return { ...base, type: 'group', fields: toFields(shape.shape) };
    case 'json':
      return { ...base, type: 'json', admin: { description: 'Advanced: structured data (JSON).' } };
  }
}

const toFields = (shape: ObjectShape): Field[] => Object.entries(shape).map(([k, s]) => toField(k, s));

/** One admin tab per top-level section of a page; loose top-level values go in a "General" tab. */
export function fieldsFor(defaults: Record<string, unknown>): Field[] {
  const shape = inferObject([defaults]);
  const general: Field[] = [];
  const tabs: Tab[] = [];
  for (const [k, s] of Object.entries(shape)) {
    if (s.kind === 'object') tabs.push({ name: dbKey(k), label: label(k), fields: toFields(s.shape) });
    else general.push(toField(k, s));
  }
  if (general.length) tabs.unshift({ label: 'General', fields: general });
  return [{ type: 'tabs', tabs }];
}

/* ---------------- Data conversion ---------------- */

/** Media on this site is served as a relative path so it works on any domain; external (e.g. S3) URLs stay absolute. */
function relativeUrl(url: string) {
  const own = process.env.NEXT_PUBLIC_SERVER_URL;
  return own && url.startsWith(own) ? url.slice(own.replace(/\/$/, '').length) || '/' : url;
}

export type MediaLookup = (path: string) => number | string | undefined;

/** Content value → Payload document data (for seeding). */
export function toCms(defaults: Record<string, unknown>, value: Record<string, unknown>, media: MediaLookup) {
  return convertObject(inferObject([defaults]), value, 'in', media) as Record<string, unknown>;
}

/** Payload document → content value; anything missing falls back to the defaults. */
export function fromCms<T extends Record<string, unknown>>(defaults: T, doc: Record<string, unknown>): T {
  return convertObject(inferObject([defaults]), doc, 'out', undefined, defaults) as T;
}

function convertObject(shape: ObjectShape, value: unknown, dir: 'in' | 'out', media?: MediaLookup, fallback?: unknown) {
  if (!isPlainObject(value)) return dir === 'out' ? fallback : undefined;
  const out: Record<string, unknown> = {};
  const fb = isPlainObject(fallback) ? fallback : {};
  for (const [k, s] of Object.entries(shape)) {
    const v = dir === 'in' ? value[k] : value[dbKey(k)];
    const converted = convert(s, v, dir, media, fb[k]);
    // Leave optional keys out entirely when empty, so `'key' in obj` checks keep working.
    if (converted !== undefined && converted !== null) out[dir === 'in' ? dbKey(k) : contentKey(dbKey(k))] = converted;
  }
  return out;
}

function convert(shape: Shape, v: unknown, dir: 'in' | 'out', media?: MediaLookup, fallback?: unknown): unknown {
  if (v === undefined || v === null) return dir === 'out' && shape.kind === 'image' ? fallback : undefined;
  switch (shape.kind) {
    case 'image':
      if (dir === 'in') return media?.(v as string);
      return isPlainObject(v) && typeof v.url === 'string' ? relativeUrl(v.url) : fallback; // unresolved id → default image
    case 'stringList':
      if (!Array.isArray(v)) return undefined;
      return dir === 'in'
        ? v.map((s) => ({ value: s }))
        : v.map((row) => (isPlainObject(row) ? row.value : row)).filter((s) => typeof s === 'string');
    case 'list':
      if (!Array.isArray(v)) return undefined;
      return v.map((row, i) =>
        convertObject(shape.item, row, dir, media, Array.isArray(fallback) ? fallback[i] : undefined),
      );
    case 'object':
      return convertObject(shape.shape, v, dir, media, fallback);
    case 'text':
      return typeof v === 'string' ? v : undefined;
    case 'boolean':
      return v === true;
    default:
      return v;
  }
}
