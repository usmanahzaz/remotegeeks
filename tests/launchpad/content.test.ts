import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PAGES } from '../../lib/cms/pages';
import { docs } from '../../content/docs';
import { PLAN_SEEDS } from '../../content/plans';

test('no page mentions Web Hosting or cPanel any more (the start-up script rewrites any saved page that does)', () => {
  for (const [slug, page] of Object.entries(PAGES)) {
    assert.ok(!/cpanel|\/web-hosting|web hosting/i.test(JSON.stringify(page.defaults)), `${slug} still mentions it`);
  }
  assert.ok(!('web-hosting' in PAGES));
  assert.ok(PLAN_SEEDS.every((p) => (p.product as string) !== 'web'));
});

test('docs: every guide is in the menu, has its own address, and its contents list matches its headings', () => {
  const slugs = docs.pages.map((p) => p.slug);
  assert.equal(new Set(slugs).size, slugs.length, 'slugs are unique');
  const inNav = docs.nav.flatMap((g) => g.items.map((i) => i.page));
  assert.deepEqual([...inNav].sort(), [...slugs].sort(), 'menu and guides match');
  assert.ok(slugs.includes(docs.defaultPage));
  for (const page of docs.pages) {
    assert.match(page.slug, /^[a-z0-9-]{3,60}$/);
    const headings = page.blocks.flatMap((b) => (b.type === 'heading' ? [b.id] : []));
    assert.deepEqual(page.toc.map((t) => t.id), headings, `${page.slug}: contents list`);
    assert.equal(new Set(headings).size, headings.length, `${page.slug}: heading ids are unique`);
    assert.ok(page.blocks.length >= 4 && page.lede.length > 20);
  }
});

test('docs: links inside guides go to pages that exist; nothing names a supplier we hide', () => {
  const routes = new Set(['/domains', '/premium-email', '/google-workspace', '/launchpad', '/status', '/contact', ...docs.pages.map((p) => `/docs/${p.slug}`)]);
  const text = JSON.stringify(docs.pages);
  for (const m of text.matchAll(/\]\((\/[^)\s"]*)\)/g)) assert.ok(routes.has(m[1]), `unknown link ${m[1]}`);
  assert.ok(!/coolify|resellerclub|railway/i.test(text));
  // The topics the guides must cover
  for (const need of ['deploy-your-first-app', 'buy-a-domain', 'premium-email', 'google-workspace']) assert.ok(docs.pages.some((p) => p.slug === need), need);
});
