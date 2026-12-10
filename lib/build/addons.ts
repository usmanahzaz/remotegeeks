/**
 * The builder's Add-ons tab.
 * - INCLUDED: things Geekie already builds when asked. "Add with Geekie" writes the request into the chat (it costs one
 *   message, like any change). Some need the site's database, which comes with the Starter plan and up.
 * - ADDONS (coming soon): not on sale yet. "Notify me" is noted in the audit log (build.addon_interest).
 */
export type AddonIcon = 'shield' | 'calendar' | 'search' | 'chart' | 'backup' | 'cart' | 'mail';

export type Included = { key: string; title: string; text: string; icon: AddonIcon; prompt: string; needsDatabase?: boolean; versions?: boolean };

export const INCLUDED: Included[] = [
  { key: 'bookings', title: 'Bookings and forms', text: 'Booking and enquiry forms, saved to your site with a page to see them all.', icon: 'calendar', needsDatabase: true,
    prompt: 'Add a booking form (name, email, phone, date, time, number of people, notes). Save each booking, and add a page where I can sign in and see all bookings.' },
  { key: 'seo', title: 'SEO and Google listing', text: 'Search titles and descriptions for every page, a sitemap and share previews.', icon: 'search',
    prompt: 'Improve the SEO: a clear title and description for every page, Open Graph share previews, a sitemap.xml and robots.txt, and proper headings and image alt text.' },
  { key: 'analytics', title: 'Visitor analytics', text: 'Simple, private visitor counts per page, on a page only you can see.', icon: 'chart', needsDatabase: true,
    prompt: 'Add simple, privacy-friendly visitor analytics: count page views per page and per day (no cookies, no personal data), and add a page where I can sign in and see the numbers.' },
  { key: 'store', title: 'Online store', text: 'Product pages and a catalogue you manage, with orders sent to you.', icon: 'cart', needsDatabase: true,
    prompt: 'Add an online store: a products page with photos, prices and descriptions that I can manage after signing in, and an order form that saves each order for me to see.' },
  { key: 'backups', title: 'Backups and versions', text: 'Every change is saved. Go back to any version from the Version menu above the preview.', icon: 'backup', versions: true, prompt: '' },
];

export type Addon = { key: string; title: string; text: string; icon: AddonIcon };

export const ADDONS: Addon[] = [
  { key: 'security', title: 'Security by Palo Alto Networks', text: 'Web firewall, bot and DDoS protection, and threat reports for your site.', icon: 'shield' },
];
