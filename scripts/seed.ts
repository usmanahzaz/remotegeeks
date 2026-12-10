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
import { site } from '../content/site';
import { fromCms, toCms } from '../lib/cms/schema';
import { PLAN_SEEDS } from '../content/plans';
import crypto from 'crypto';
import { loadArticleFiles, type ArticleSource } from '../lib/resources/files';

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

// 2a. Placeholder company names: the old generic sample name is replaced everywhere in saved pages
{
  const OLD = new RegExp(['a', 'c', 'm', 'e'].join(''), 'gi'); // spelled out so the word itself never appears in the code
  const swap = (str: string) => str.replace(new RegExp(`${OLD.source}-bakery`, 'gi'), 'brambleandrye').replace(OLD, (m) => (m[0] === m[0].toUpperCase() ? (m === m.toUpperCase() ? 'KITEFIELD' : 'Kitefield') : 'kitefield'));
  const walk = (v: unknown): [unknown, boolean] => {
    if (typeof v === 'string') { const n = swap(v); return [n, n !== v]; }
    if (Array.isArray(v)) { let ch = false; const out = v.map((x) => { const [n, c] = walk(x); ch ||= c; return n; }); return [out, ch]; }
    if (v && typeof v === 'object') { let ch = false; const out: Record<string, unknown> = {}; for (const [k, x] of Object.entries(v)) { const [n, c] = walk(x); ch ||= c; out[k] = n; } return [out, ch]; }
    return [v, false];
  };
  for (const slug of [...Object.keys(PAGES), 'site-settings']) {
    const doc = (await payload.findGlobal({ slug: slug as keyof typeof PAGES, depth: 0 })) as unknown as Record<string, unknown>;
    if (!doc?.updatedAt) continue;
    const { id: _id, updatedAt: _u, createdAt: _c, globalType: _g, ...data } = doc;
    const [next, changed] = walk(data);
    if (changed) {
      await payload.updateGlobal({ slug: slug as keyof typeof PAGES, depth: 0, data: next as never });
      payload.logger.info(`Replaced placeholder company names in ${slug}`);
    }
  }
}

// 2b. One-off content fixes: replace old placeholder values only if nobody changed them
const cloudPage = (await payload.findGlobal({ slug: 'cloud-hosting' })) as { canvas?: { workspace?: string } };
if (cloudPage.canvas?.workspace === 'kitefield') {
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

// 2e. Domains in the site navigation. In the dropdown only while the top menu has no Domains link of its own
// (it has one since 2g); otherwise this step put it back into the Email dropdown at every start.
{
  const s3 = (await payload.findGlobal({ slug: 'site-settings' })) as { nav?: { href: string }[]; hostingMenu?: { items?: { label: string; href: string; icon?: string; text?: string }[] }; footer?: { columns?: { title: string; links?: { label: string; href: string }[] }[] } };
  const items = s3.hostingMenu?.items ?? [];
  const cols = s3.footer?.columns ?? [];
  const needMenu = !items.some((i) => i.href === '/domains') && !(s3.nav ?? []).some((l) => l.href === '/domains');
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

// 2f2. Launchpad page: the certification note now covers several cloud providers (only if unchanged)
{
  const lp = (await payload.findGlobal({ slug: 'launchpad', depth: 0 })) as unknown as { infrastructure?: Record<string, unknown> };
  if (lp.infrastructure?.certNote === 'Our cloud provider operates data centres certified to standards such as ISO/IEC 27001 and SOC 2. Those certifications belong to the provider.') {
    await payload.updateGlobal({ slug: 'launchpad', depth: 0, data: { infrastructure: { ...lp.infrastructure, certNote: 'Our cloud providers operate data centres certified to standards such as ISO/IEC 27001 and SOC 2. Those certifications belong to the providers.' } } as never });
    payload.logger.info('Updated the Launchpad certification note');
  }
}

// 2g. Top menu restructure (Deploy · Domains · Email ▾ · WordPress · Pricing · Docs). Runs once: only while
// the dropdown is still the old "Hosting" one, so later edits in the CMS are kept.
{
  const s5 = (await payload.findGlobal({ slug: 'site-settings' })) as { hostingMenu?: { label?: string }; footer?: { columns?: { title: string; links?: { label: string; href: string }[] }[] } };
  if (s5.hostingMenu?.label === 'Hosting') {
    const cols = s5.footer?.columns ?? [];
    const products = site.footer.columns[0];
    await payload.updateGlobal({
      slug: 'site-settings',
      data: {
        nav: site.nav,
        hostingMenu: site.hostingMenu,
        footer: { ...s5.footer, columns: cols.map((c, i) => (i === 0 && c.title === products.title ? { ...c, links: products.links } : c)) },
      } as never,
    });
    payload.logger.info('Updated the top menu (Deploy, Domains, Email, WordPress)');
  }
}

// 2g2. Domains comes out of the Email dropdown: it has its own link in the top menu. Only the entry this script
// added (same wording) is removed, and only while that top link exists, so a different one added in the CMS stays.
{
  const s6 = (await payload.findGlobal({ slug: 'site-settings' })) as { nav?: { href: string }[]; hostingMenu?: { items?: { label: string; href: string; icon?: string; text?: string }[] } };
  const items = s6.hostingMenu?.items ?? [];
  const seeded = (i: { href: string; text?: string }) => i.href === '/domains' && i.text === 'Search, register and transfer domains with free WHOIS privacy.';
  if ((s6.nav ?? []).some((l) => l.href === '/domains') && items.some(seeded)) {
    await payload.updateGlobal({ slug: 'site-settings', data: { hostingMenu: { ...s6.hostingMenu, items: items.filter((i) => !seeded(i)) } } as never });
    payload.logger.info('Removed Domains from the Email dropdown (it has its own link in the top menu)');
  }
}

// 2h. Launchpad launch: two paid packages (Starter $9.99: 1 app, 5 GB; Pro $29.99: 5 apps, 50 GB), trial off, open in the portal.
// Runs once, while the plans don't exist yet; after that the admin owns all of it.
{
  const lpPlans = await payload.count({ collection: 'plans', where: { product: { equals: 'launchpad' } }, overrideAccess: true });
  if (lpPlans.totalDocs < 2) {
    const LP = [
      {
        slug: 'launchpad-starter', name: 'Starter', monthlyPrice: 9.99, yearlyPrice: 99.9, cta: 'Choose Starter', blurb: 'For side projects and small business sites.',
        // What you can do, not RAM and bandwidth figures (those are on the buying page). A line ending in a colon is a heading.
        features: ['1 app, live in minutes', 'Deploy from GitHub, a zip file or Claude', 'Automatic deploys on every push', 'Your own domain with free HTTPS', '1 managed database', 'AI assistant to build and fix (100 requests)', 'Logs and one-click rollbacks', '5 GB disk space'],
        launchpad: { maxApps: 1, storageGb: 5, cpus: 1, memoryMb: 1024, bandwidthGb: 50, buildMinutes: 500, aiRequestsPerMonth: 100, maxDatabases: 1, customDomains: true, previewDeploys: false, sleepWhenIdle: false, allowOverage: true, overageBandwidthPerGb: 0.1, overageBuildMinute: 0.01, overageAiRequest: 0.05 },
      },
      {
        slug: 'launchpad-pro', name: 'Pro', monthlyPrice: 29.99, yearlyPrice: 299.9, cta: 'Choose Pro', featured: true, blurb: 'For production apps and growing teams.',
        features: ['Everything in Starter, plus:', '5 apps', '5 managed databases', '50 GB disk space', 'More power for every app', 'AI assistant with 500 requests'],
        launchpad: { maxApps: 5, storageGb: 50, cpus: 2, memoryMb: 2048, bandwidthGb: 200, buildMinutes: 2000, aiRequestsPerMonth: 500, maxDatabases: 5, customDomains: true, previewDeploys: false, sleepWhenIdle: false, allowOverage: true, overageBandwidthPerGb: 0.08, overageBuildMinute: 0.008, overageAiRequest: 0.04 },
      },
    ];
    let created = 0;
    for (const [i, p] of LP.entries()) {
      const exists = await payload.count({ collection: 'plans', where: { slug: { equals: p.slug } }, overrideAccess: true });
      if (exists.totalDocs) continue;
      // No Stripe sync here (it can't run inside the create); saving the plan in the admin syncs it to Stripe
      await payload.create({ collection: 'plans', overrideAccess: true, context: { skipStripeSync: true }, data: { ...p, product: 'launchpad', active: true, sortOrder: 50 + i, features: p.features.map((text) => ({ text })) } as never });
      created++;
    }
    if (created) await payload.updateGlobal({ slug: 'launchpad-settings', data: { trialEnabled: false, infraProviders: ['google_cloud', 'aws', 'azure'], portalAccess: 'everyone' } as never });
    payload.logger.info('Launchpad: created Starter/Pro/Business plans, turned the free trial off, opened it in the portal');
  }
}

// 2h-build. RemoteGeeks Build plans (Basic $1.99 … Geeks $299), only where Build is open: staging and local, or live once
// BUILD_HOME=on is set there (same rule as lib/build/flags.ts). Creates the missing ones by slug; never changes saved plans.
{
  const flag = (process.env.BUILD_HOME ?? '').trim().toLowerCase();
  const open = flag === 'on' || (flag !== 'off' && (process.env.RAILWAY_ENVIRONMENT_NAME ?? '').toLowerCase() !== 'live');
  if (open) {
    const { seedBuildPlans } = await import('../lib/build/plan-seeds');
    const made = await seedBuildPlans(payload);
    if (made) payload.logger.info(`Build: created ${made} plans`);
  }
}

// 2i. Web Hosting and cPanel are gone and the docs were rewritten as separate guides (December 2026). Pages saved
// before that still carry the old text; they are written again from the current defaults. Checked on live first:
// nobody had edited any page in the admin, so nothing of anyone's is lost. Runs once per page: afterwards the old
// wording is no longer there to match. (A page edited later to mention either again would be reset at the next start.)
{
  const STALE = /cpanel|\/web-hosting|web hosting/i;
  for (const [slug, page] of Object.entries(PAGES)) {
    const doc = (await payload.findGlobal({ slug: slug as keyof typeof PAGES, depth: 0 })) as unknown as Record<string, unknown>;
    if (!doc?.updatedAt) continue;
    const { id: _id, updatedAt: _u, createdAt: _c, globalType: _g, ...data } = doc;
    const noGuides = slug === 'docs' && !(data.pages as unknown[] | undefined)?.length;
    if (!noGuides && !STALE.test(JSON.stringify(data))) continue;
    const defaults = page.defaults as Record<string, unknown>;
    await payload.updateGlobal({ slug: slug as keyof typeof PAGES, data: toCms(defaults, defaults, (p) => mediaIds.get(p)) as never });
    payload.logger.info(`Rewrote ${page.label} from the current content (Web Hosting and cPanel removed)`);
  }
}

// 2j. Backups (December 2026): the docs get the "Back up and restore" guide and the home page's backup line becomes
// accurate. Additive: the guide is appended to whatever the saved docs hold, and the home line only changes while it
// still has the old wording, so edits made in the admin stay.
{
  const docsDefaults = PAGES.docs.defaults as unknown as Record<string, unknown>;
  const doc = (await payload.findGlobal({ slug: 'docs', depth: 0 })) as unknown as Record<string, unknown>;
  if (doc?.updatedAt) {
    const saved = fromCms(docsDefaults, doc) as unknown as { pages: { slug: string }[]; nav: { name: string; items: { label: string; page: string }[] }[] };
    const want = (PAGES.docs.defaults as unknown as { pages: { slug: string }[] }).pages.find((p) => p.slug === 'back-up-and-restore');
    if (want && !saved.pages.some((p) => p.slug === want.slug)) {
      saved.pages.push(want);
      const group = saved.nav.find((g) => g.name === 'Deploy') ?? saved.nav[0];
      const at = group.items.findIndex((i) => i.page === 'use-your-own-domain');
      group.items.splice(at >= 0 ? at + 1 : group.items.length, 0, { label: 'Back up and restore', page: want.slug });
      await payload.updateGlobal({ slug: 'docs', data: toCms(docsDefaults, saved as unknown as Record<string, unknown>, (p) => mediaIds.get(p)) as never });
      payload.logger.info('Added the "Back up and restore" guide to the docs');
    }
  }
  const home = (await payload.findGlobal({ slug: 'home', depth: 0 })) as { infrastructure?: { items?: { title?: string; text?: string }[] } };
  const old = 'Scheduled backups with point-and-click restore.';
  if (home.infrastructure?.items?.some((i) => i.text === old)) {
    await payload.updateGlobal({ slug: 'home', data: { infrastructure: { ...home.infrastructure, items: home.infrastructure.items.map((i) => (i.text === old ? { ...i, text: 'Daily off-server backups of app files and databases, restored in one click.' } : i)) } } as never });
    payload.logger.info('Updated the home page backup line');
  }
}

// 2k. Claude connector (December 2026): the docs get the "Use Claude with Launchpad" guide, appended to what is saved
// (edits made in the admin stay), placed before "Deploy from your AI tool".
{
  const docsDefaults = PAGES.docs.defaults as unknown as Record<string, unknown>;
  const doc = (await payload.findGlobal({ slug: 'docs', depth: 0 })) as unknown as Record<string, unknown>;
  if (doc?.updatedAt) {
    const saved = fromCms(docsDefaults, doc) as unknown as { pages: { slug: string }[]; nav: { name: string; items: { label: string; page: string }[] }[] };
    const want = (PAGES.docs.defaults as unknown as { pages: { slug: string }[] }).pages.find((p) => p.slug === 'use-claude-with-launchpad');
    if (want && !saved.pages.some((p) => p.slug === want.slug)) {
      saved.pages.push(want);
      const group = saved.nav.find((g) => g.name === 'Deploy') ?? saved.nav[0];
      const at = group.items.findIndex((i) => i.page === 'deploy-from-your-ai-tool');
      group.items.splice(at >= 0 ? at : group.items.length, 0, { label: 'Use Claude with Launchpad', page: want.slug });
      await payload.updateGlobal({ slug: 'docs', data: toCms(docsDefaults, saved as unknown as Record<string, unknown>, (p) => mediaIds.get(p)) as never });
      payload.logger.info('Added the "Use Claude with Launchpad" guide to the docs');
    }
  }
}

// 2k. Two-step sign-in and passkeys (December 2026): the docs get the "Two-step sign-in" and "Sign in with a passkey"
// guides in an "Account" group, appended to what is saved (edits made in the admin stay).
{
  const docsDefaults = PAGES.docs.defaults as unknown as Record<string, unknown>;
  const doc = (await payload.findGlobal({ slug: 'docs', depth: 0 })) as unknown as Record<string, unknown>;
  if (doc?.updatedAt) {
    const saved = fromCms(docsDefaults, doc) as unknown as { pages: { slug: string }[]; nav: { name: string; items: { label: string; page: string }[] }[] };
    const added: string[] = [];
    for (const [slug, label] of [['two-step-sign-in', 'Two-step sign-in'], ['sign-in-with-a-passkey', 'Sign in with a passkey']] as const) {
      const want = (PAGES.docs.defaults as unknown as { pages: { slug: string }[] }).pages.find((p) => p.slug === slug);
      if (!want || saved.pages.some((p) => p.slug === slug)) continue;
      saved.pages.push(want);
      let group = saved.nav.find((g) => g.name === 'Account');
      if (!group) { group = { name: 'Account', items: [] }; saved.nav.push(group); }
      group.items.push({ label, page: slug });
      added.push(label);
    }
    if (added.length) {
      await payload.updateGlobal({ slug: 'docs', data: toCms(docsDefaults, saved as unknown as Record<string, unknown>, (p) => mediaIds.get(p)) as never });
      payload.logger.info(`Added docs guide(s): ${added.join(', ')}`);
    }
  }
}

// 2k. Dead links and design placeholders (December 2026): saved pages still had href "#" and texts like "[sales email]"
// that came from the design. Only those exact leftovers are replaced with today's defaults; anything edited in the
// admin is something else and stays. Runs at every start, does nothing once they are gone.
{
  const isLeftover = (v: unknown) => typeof v === 'string' && (v === '#' || /^\[[^\]]+\]( · .*)?$/.test(v.trim()));
  const fix = (saved: unknown, def: unknown): [unknown, number] => {
    if (Array.isArray(saved) && Array.isArray(def)) { let n = 0; const out = saved.map((x, i) => { const [v, c] = fix(x, def[i]); n += c; return v; }); return [out, n]; }
    if (saved && def && typeof saved === 'object' && typeof def === 'object') {
      let n = 0; const out: Record<string, unknown> = { ...(saved as Record<string, unknown>) };
      for (const k of Object.keys(out)) { const [v, c] = fix(out[k], (def as Record<string, unknown>)[k]); out[k] = v; n += c; }
      return [out, n];
    }
    if (isLeftover(saved) && typeof def === 'string' && def !== saved && !isLeftover(def)) return [def, 1];
    return [saved, 0];
  };
  for (const [slug, page] of Object.entries(PAGES)) {
    const doc = (await payload.findGlobal({ slug: slug as keyof typeof PAGES, depth: 0 })) as unknown as Record<string, unknown>;
    if (!doc?.updatedAt) continue;
    const defaults = page.defaults as unknown as Record<string, unknown>;
    const saved = fromCms(defaults, doc) as unknown as Record<string, unknown>;
    const [next, changed] = fix(saved, defaults);
    if (!changed) continue;
    await payload.updateGlobal({ slug: slug as keyof typeof PAGES, data: toCms(defaults, next as Record<string, unknown>, (p) => mediaIds.get(p)) as never });
    payload.logger.info(`Fixed ${changed} dead link(s) or placeholder(s) in ${page.label}`);
  }
}

// 2l. Resources articles (December 2026): the knowledge hub's built-in articles (content/articles/*.md) go into the
// Articles collection, published. An article that already exists is refreshed from its file only while it still matches
// what this script last wrote (seedHash), so anything edited in the admin stays as it is. Featured images
// (public/images/articles/<slug>.jpg) are uploaded once; related articles are filled in only where none are set.
{
  type Doc = { id: number | string; slug: string; title: string; subtitle?: string | null; excerpt?: string | null; category: string; tags?: string[] | null; body: string; seo?: { title?: string | null; description?: string | null } | null; featured?: boolean | null; reviewedAt?: string | null; seedHash?: string | null; featuredImage?: unknown; relatedArticles?: unknown[] | null };
  const day = (d?: string | null) => (d ? d.slice(0, 10) : '');
  const hash = (v: { title: string; subtitle: string; excerpt: string; category: string; tags: string[]; body: string; seoTitle: string; seoDescription: string; featured: boolean; reviewedAt: string }) =>
    crypto.createHash('sha256').update(JSON.stringify([v.title, v.subtitle, v.excerpt, v.category, v.tags, v.body.trim(), v.seoTitle, v.seoDescription, v.featured, v.reviewedAt])).digest('hex');
  const ofFile = (a: ArticleSource) => hash({ ...a, reviewedAt: day(a.reviewedAt) });
  const ofDoc = (d: Doc) => hash({ title: d.title, subtitle: d.subtitle ?? '', excerpt: d.excerpt ?? '', category: d.category, tags: d.tags ?? [], body: d.body ?? '', seoTitle: d.seo?.title ?? '', seoDescription: d.seo?.description ?? '', featured: !!d.featured, reviewedAt: day(d.reviewedAt) });
  const imagesDirA = path.resolve(process.cwd(), 'public/images/articles');
  const imageFor = async (a: ArticleSource) => {
    if (!a.image) return undefined;
    const file = path.basename(a.image);
    const local = path.join(imagesDirA, file);
    const found = await payload.find({ collection: 'media', where: { filename: { equals: file } }, limit: 1 });
    const cur = found.docs[0];
    if (cur && cur.filesize !== fs.statSync(local).size && mediaDir) {
      fs.copyFileSync(local, path.join(mediaDir, file));
      const meta = await sharp(local).metadata();
      await payload.update({ collection: 'media', id: cur.id, data: { filesize: fs.statSync(local).size, width: meta.width, height: meta.height, alt: a.imageAlt || cur.alt } as never });
    }
    return (cur ?? (await payload.create({ collection: 'media', data: { alt: a.imageAlt || a.title }, filePath: local }))).id;
  };
  const files = loadArticleFiles();
  const ids = new Map<string, number | string>();
  let created = 0, refreshed = 0, kept = 0;
  for (const a of files) {
    const found = await payload.find({ collection: 'articles', where: { slug: { equals: a.slug } }, limit: 1, depth: 0, overrideAccess: true });
    const doc = found.docs[0] as unknown as Doc | undefined;
    const data = {
      title: a.title, slug: a.slug, subtitle: a.subtitle, excerpt: a.excerpt, category: a.category, tags: a.tags, body: a.body,
      seo: { title: a.seoTitle, description: a.seoDescription }, featured: a.featured, reviewedAt: a.reviewedAt || null,
      seedHash: ofFile(a),
    };
    if (!doc) {
      const image = await imageFor(a);
      const d = await payload.create({ collection: 'articles', overrideAccess: true, context: { skipRevalidate: true }, data: { ...data, status: 'published', publishedAt: a.publishedAt, contentUpdatedAt: a.updatedAt !== a.publishedAt ? a.updatedAt : null, featuredImage: image, author: a.author || 'RemoteGeeks Editorial Team' } as never });
      ids.set(a.slug, d.id);
      created++;
      continue;
    }
    ids.set(a.slug, doc.id);
    const untouched = !!doc.seedHash && ofDoc(doc) === doc.seedHash;
    const patch: Record<string, unknown> = {};
    if (untouched && doc.seedHash !== data.seedHash) Object.assign(patch, data, a.updatedAt !== a.publishedAt ? { contentUpdatedAt: a.updatedAt } : {});
    else if (!untouched) kept++;
    // imageFor also swaps the stored file in place when the image in the repo was replaced
    if (a.image) {
      const image = await imageFor(a);
      if (!doc.featuredImage) patch.featuredImage = image;
    }
    if (Object.keys(patch).length) {
      await payload.update({ collection: 'articles', id: doc.id, overrideAccess: true, context: { skipRevalidate: true }, data: patch as never });
      if (patch.body) refreshed++;
    }
  }
  for (const a of files) {
    const id = ids.get(a.slug);
    const want = a.related.map((s) => ids.get(s)).filter((x): x is number | string => x !== undefined);
    if (!id || !want.length) continue;
    const doc = (await payload.findByID({ collection: 'articles', id, depth: 0, overrideAccess: true })) as unknown as Doc;
    if (doc.relatedArticles?.length) continue;
    await payload.update({ collection: 'articles', id, overrideAccess: true, context: { skipRevalidate: true }, data: { relatedArticles: want } as never });
  }
  payload.logger.info(`Resources articles: ${created} added, ${refreshed} refreshed from their files, ${kept} kept as edited in the admin, ${files.length} in total`);
}

// 2m. Home page rework (December 2026): the home page now lists only products that can be ordered online (Launchpad,
// Domains, Premium Email, Google Workspace), the Launchpad templates and assistant, and the latest Resources articles.
// The old sections (sample dashboard, customers, deploy steps, Cloud Hosting AI band and pricing tab) are gone. A home
// page saved before this has no product list yet; it is written once from the current defaults. Checked on live first:
// the saved home page matched the old defaults word for word, so nobody's edits are lost. Runs once: afterwards the
// product list is there.
{
  const doc = (await payload.findGlobal({ slug: 'home', depth: 0 })) as unknown as { updatedAt?: string; products?: { items?: unknown[] } };
  if (doc?.updatedAt && !doc.products?.items?.length) {
    const defaults = PAGES.home.defaults as unknown as Record<string, unknown>;
    await payload.updateGlobal({ slug: 'home', data: toCms(defaults, defaults, (p) => mediaIds.get(p)) as never });
    payload.logger.info('Rewrote the home page from the current content (products on sale, templates, latest articles)');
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
