/**
 * Fill the CMS with the site's current content: uploads every image in public/images
 * to Media, then writes each page's defaults into its global.
 *
 *   npm run seed            → only fills pages that have never been saved
 *   npm run seed -- --force → overwrites every page with the defaults (loses CMS edits!)
 */
import fs from 'fs';
import path from 'path';
import sharp from 'sharp';
import { getPayload } from 'payload';
import config from '@payload-config';
import { PAGES } from '../lib/cms/pages';
import { toCms } from '../lib/cms/schema';
import { PLAN_SEEDS } from '../content/plans';

const force = process.argv.includes('--force');
const imagesDir = path.resolve(process.cwd(), 'public/images');

const payload = await getPayload({ config });
const mediaDir = payload.collections.media.config.upload?.staticDir;

// 1. Media: one document per image file, reused on re-runs
const mediaIds = new Map<string, number | string>();
for (const file of fs.readdirSync(imagesDir).filter((f) => /\.(png|jpe?g|webp|svg|gif)$/i.test(f))) {
  const existing = await payload.find({ collection: 'media', where: { filename: { equals: file } }, limit: 1 });
  const localPath = path.join(imagesDir, file);
  const current = existing.docs[0];
  // The image in the repo was replaced: swap the stored file in place so pages keep pointing at it
  if (current && current.filesize !== fs.statSync(localPath).size && mediaDir) {
    fs.copyFileSync(localPath, path.join(mediaDir, file));
    const meta = await sharp(localPath).metadata();
    await payload.update({ collection: 'media', id: current.id, data: { filesize: fs.statSync(localPath).size, width: meta.width, height: meta.height } as never });
    payload.logger.info(`Refreshed image ${file}`);
  }
  const doc =
    current ??
    (await payload.create({
      collection: 'media',
      data: { alt: file.replace(/\.[^.]+$/, '').replace(/-/g, ' ') },
      filePath: localPath,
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

// 2b. One-off content fixes: replace old placeholder values only if nobody changed them
const cloudPage = (await payload.findGlobal({ slug: 'cloud-hosting' })) as { canvas?: { workspace?: string } };
if (cloudPage.canvas?.workspace === 'acme') {
  await payload.updateGlobal({ slug: 'cloud-hosting', data: { canvas: { ...cloudPage.canvas, workspace: 'RemoteGeeks' } } as never });
  payload.logger.info('Renamed the Cloud Hosting demo workspace to RemoteGeeks');
}

// 2c. Premium Email in the site navigation (pages saved before it existed don't get new defaults)
const siteSettings = (await payload.findGlobal({ slug: 'site-settings' })) as {
  hostingMenu?: { items?: { label: string; href: string; icon?: string; text?: string }[] };
  footer?: { columns?: { title: string; links?: { label: string; href: string }[] }[] };
};
const menuItems = siteSettings.hostingMenu?.items ?? [];
const footerCols = siteSettings.footer?.columns ?? [];
const footerHasEmail = footerCols.some((c) => c.links?.some((l) => l.href === '/premium-email'));
if (!menuItems.some((i) => i.href === '/premium-email') || !footerHasEmail) {
  await payload.updateGlobal({
    slug: 'site-settings',
    data: {
      hostingMenu: { ...siteSettings.hostingMenu, items: menuItems.some((i) => i.href === '/premium-email') ? menuItems : [...menuItems, { label: 'Premium Email', href: '/premium-email', icon: 'mail', text: 'Professional email on your own domain, on every device.' }] },
      footer: { ...siteSettings.footer, columns: footerCols.map((c) => ({ ...c, links: (c.links ?? []).map((l) => (l.label === 'Business Email' && l.href === '/web-hosting' ? { label: 'Premium Email', href: '/premium-email' } : l)) })) },
    } as never,
  });
  payload.logger.info('Added Premium Email to the site navigation');
}

// 2d. Legal links in the footer (were placeholders)
{
  const s2 = (await payload.findGlobal({ slug: 'site-settings' })) as { footer?: { columns?: { title: string; links?: { label: string; href: string }[] }[] } };
  const cols = s2.footer?.columns ?? [];
  const legal: Record<string, string> = { Terms: '/legal/terms', Privacy: '/legal/privacy' };
  if (cols.some((c) => c.links?.some((l) => legal[l.label] && l.href === '#'))) {
    await payload.updateGlobal({ slug: 'site-settings', data: { footer: { ...s2.footer, columns: cols.map((c) => ({ ...c, links: (c.links ?? []).map((l) => (legal[l.label] && l.href === '#' ? { ...l, href: legal[l.label] } : l)) })) } } as never });
    payload.logger.info('Linked Terms and Privacy in the footer');
  }
}

// 2e. Domains in the site navigation
{
  const s3 = (await payload.findGlobal({ slug: 'site-settings' })) as { hostingMenu?: { items?: { label: string; href: string; icon?: string; text?: string }[] }; footer?: { columns?: { title: string; links?: { label: string; href: string }[] }[] } };
  const items = s3.hostingMenu?.items ?? [];
  const cols = s3.footer?.columns ?? [];
  const needMenu = !items.some((i) => i.href === '/domains');
  const needFooter = !cols.some((c) => c.links?.some((l) => l.href === '/domains'));
  if (needMenu || needFooter) {
    const at = items.findIndex((i) => i.href === '/premium-email');
    const domainItem = { label: 'Domains', href: '/domains', icon: 'pin', text: 'Search, register and transfer domains with free WHOIS privacy.' };
    const newItems = needMenu ? (at >= 0 ? [...items.slice(0, at), domainItem, ...items.slice(at)] : [...items, domainItem]) : items;
    const newCols = needFooter ? cols.map((c, i) => (i === 0 ? { ...c, links: [{ label: 'Domains', href: '/domains' }, ...(c.links ?? [])] } : c)) : cols;
    await payload.updateGlobal({ slug: 'site-settings', data: { hostingMenu: { ...s3.hostingMenu, items: newItems }, footer: { ...s3.footer, columns: newCols } } as never });
    payload.logger.info('Added Domains to the site navigation');
  }
}

// 2f. Google Workspace in the site navigation (right after Premium Email); only adds, never removes
{
  const s4 = (await payload.findGlobal({ slug: 'site-settings' })) as { hostingMenu?: { items?: { label: string; href: string; icon?: string; text?: string }[] }; footer?: { columns?: { title: string; links?: { label: string; href: string }[] }[] } };
  const items = s4.hostingMenu?.items ?? [];
  const cols = s4.footer?.columns ?? [];
  const needMenu = !items.some((i) => i.href === '/google-workspace');
  const needFooter = !cols.some((c) => c.links?.some((l) => l.href === '/google-workspace'));
  if (needMenu || needFooter) {
    const gwItem = { label: 'Google Workspace', href: '/google-workspace', icon: 'layers', text: 'Gmail on your domain with Drive, Meet, Docs and Gemini.' };
    const at = items.findIndex((i) => i.href === '/premium-email');
    const newItems = needMenu ? (at >= 0 ? [...items.slice(0, at + 1), gwItem, ...items.slice(at + 1)] : [...items, gwItem]) : items;
    const newCols = needFooter
      ? cols.map((c) => {
          const links = c.links ?? [];
          const i = links.findIndex((l) => l.href === '/premium-email');
          return i >= 0 ? { ...c, links: [...links.slice(0, i + 1), { label: 'Google Workspace', href: '/google-workspace' }, ...links.slice(i + 1)] } : c;
        })
      : cols;
    await payload.updateGlobal({ slug: 'site-settings', data: { hostingMenu: { ...s4.hostingMenu, items: newItems }, footer: { ...s4.footer, columns: newCols } } as never });
    payload.logger.info('Added Google Workspace to the site navigation');
  }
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

// 4. Domain extensions: a starting list, disabled and unpriced (costs come from ResellerClub or staff)
const existingTlds = await payload.count({ collection: 'tlds', overrideAccess: true });
if (existingTlds.totalDocs === 0) {
  const starter = ['.com', '.net', '.org', '.io', '.co', '.dev', '.app', '.ai', '.xyz', '.online', '.store', '.tech', '.pk', '.com.pk'];
  for (const [i, extension] of starter.entries()) {
    await payload.create({ collection: 'tlds', overrideAccess: true, context: { skipAudit: true }, data: { extension, enabled: false, popular: i < 6, sortOrder: (i + 1) * 10 } });
  }
  payload.logger.info(`Added ${starter.length} domain extensions (disabled — add costs and prices in Pricing)`);
}

process.exit(0);
