/**
 * The stand-in planner's site names (it is also the first build's safety net, so real customers can see them) and the
 * "Built with RemoteGeeks" badge on live sites. Run: npm run test:build
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { standinPlan } from '@/lib/build/plan';
import { withBadge, badgeHref } from '@/lib/build/badge';

test('the stand-in names a site after the business, never "A Website For"', () => {
  const cases: [string, string][] = [
    ['A website for Golive Test Bakery: our cakes, opening hours and where to find us', 'Golive Test Bakery'],
    ['A booking site for my barber shop with online payments', 'Barber Shop'],
    ['A website for my bakery called Crumb with our menu', 'Crumb'],
    ['Crumb Bakery website with our menu', 'Crumb Bakery'],
    ['A website for a small yoga studio called Still Point: a welcome section', 'Still Point'],
    ['An online store for handmade candles', 'Handmade Candles'],
    ['A bakery in Lahore that sells cakes and takes orders for weddings', 'Bakery'],
    ['A dashboard that shows my sales by week', 'My dashboard'],
    ['website', 'My website'],
  ];
  for (const [idea, name] of cases) assert.equal(standinPlan(idea).name, name, idea);
});

test('the badge goes in once, just before </body>, linking to the Build page', () => {
  const html = '<!doctype html>\n<html><body>\n  <div id="root"></div>\n</body></html>';
  const out = withBadge(html, 'https://remotegeeks.com/build?utm_source=badge');
  assert.match(out, /<a id="rg-badge" href="https:\/\/remotegeeks\.com\/build\?utm_source=badge"[^>]*>Built with RemoteGeeks<\/a>\s*<\/body>/);
  assert.equal(withBadge(out), out);
  assert.match(withBadge('<div id="root"></div>'), /rg-badge/);
  assert.match(badgeHref('https://remotegeeks.com/'), /^https:\/\/remotegeeks\.com\/build\?utm_source=badge/);
});
