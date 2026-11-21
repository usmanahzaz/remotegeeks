/**
 * Fill the CMS with the site's current content: uploads every image in public/images
 * to Media, then writes each page's defaults into its global.
 *
 *   npm run seed            → only fills pages that have never been saved
 *   npm run seed -- --force → overwrites every page with the defaults (loses CMS edits!)
 */
import fs from 'fs';
import path from 'path';
import { getPayload } from 'payload';
import config from '@payload-config';
import { PAGES } from '../lib/cms/pages';
import { toCms } from '../lib/cms/schema';
import { PLAN_SEEDS } from '../content/plans';

const force = process.argv.includes('--force');
const imagesDir = path.resolve(process.cwd(), 'public/images');

const payload = await getPayload({ config });

// 1. Media: one document per image file, reused on re-runs
const mediaIds = new Map<string, number | string>();
for (const file of fs.readdirSync(imagesDir).filter((f) => /\.(png|jpe?g|webp|svg|gif)$/i.test(f))) {
  const existing = await payload.find({ collection: 'media', where: { filename: { equals: file } }, limit: 1 });
  const doc =
    existing.docs[0] ??
    (await payload.create({
      collection: 'media',
      data: { alt: file.replace(/\.[^.]+$/, '').replace(/-/g, ' ') },
      filePath: path.join(imagesDir, file),
    }));
  mediaIds.set(`/images/${file}`, doc.id);
}
payload.logger.info(`Media ready: ${mediaIds.size} images`);

// 2. Pages
for (const [slug, page] of Object.entries(PAGES)) {
  const current = (await payload.findGlobal({ slug: slug as keyof typeof PAGES })) as { updatedAt?: string };
  if (current?.updatedAt && !force) {
    payload.logger.info(`Skipped ${page.label} (already edited in the CMS)`);
    continue;
  }
  const defaults = page.defaults as Record<string, unknown>;
  await payload.updateGlobal({
    slug: slug as keyof typeof PAGES,
    data: toCms(defaults, defaults, (p) => mediaIds.get(p)) as never,
  });
  payload.logger.info(`Seeded ${page.label}`);
}

// 3. Plans: only added when the catalogue is empty (never overwrites prices set in the admin)
const existingPlans = await payload.count({ collection: 'plans', overrideAccess: true });
if (existingPlans.totalDocs === 0) {
  for (const [i, p] of PLAN_SEEDS.entries()) {
    await payload.create({
      collection: 'plans',
      overrideAccess: true,
      data: { ...p, sortOrder: i, active: true, features: p.features.map((text) => ({ text })) },
    });
  }
  payload.logger.info(`Seeded ${PLAN_SEEDS.length} plans (example prices — set real ones in the admin)`);
} else {
  payload.logger.info('Skipped plans (already in the CMS)');
}

process.exit(0);
