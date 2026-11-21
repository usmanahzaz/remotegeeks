/** Dev check: confirms every page reads back from the CMS identical to its defaults (run right after a fresh seed). */
import { getPayload } from 'payload';
import config from '@payload-config';
import { PAGES } from '../lib/cms/pages';
import { fromCms } from '../lib/cms/schema';

const payload = await getPayload({ config });
let failed = 0;
const diff = (a: unknown, b: unknown, path: string, out: string[]) => {
  if (out.length > 5) return;
  // expected: images are served from the CMS; unused list fields on union rows come back empty
  if (typeof a === 'string' && typeof b === 'string' && a.startsWith('/images/') && b === a.replace('/images/', '/api/media/file/')) return;
  if (a === undefined && Array.isArray(b) && b.length === 0) return;
  if (a === undefined && b === false) return;
  if (typeof a !== typeof b || Array.isArray(a) !== Array.isArray(b)) return void out.push(`${path}: ${JSON.stringify(a)?.slice(0, 80)} ≠ ${JSON.stringify(b)?.slice(0, 80)}`);
  if (a && typeof a === 'object') {
    const keys = new Set([...Object.keys(a), ...Object.keys(b as object)]);
    for (const k of keys) diff((a as never)[k], (b as never)[k], `${path}.${k}`, out);
  } else if (a !== b) out.push(`${path}: ${JSON.stringify(a)?.slice(0, 80)} ≠ ${JSON.stringify(b)?.slice(0, 80)}`);
};
for (const [slug, page] of Object.entries(PAGES)) {
  const doc = await payload.findGlobal({ slug: slug as keyof typeof PAGES, depth: 1 });
  const got = fromCms(page.defaults as Record<string, unknown>, doc as unknown as Record<string, unknown>);
  const out: string[] = [];
  diff(page.defaults, got, slug, out);
  if (out.length) { failed++; console.log(`✗ ${page.label}\n  ` + out.join('\n  ')); } else console.log(`✓ ${page.label}`);
}
process.exit(failed ? 1 : 0);
