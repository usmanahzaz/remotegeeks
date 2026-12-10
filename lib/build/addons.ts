/**
 * Add-ons shown in the builder's Add-ons tab. None is on sale yet: each shows "Coming soon · Beta" and a "Notify me"
 * button, which is noted in the audit log (build.addon_interest) so the team knows what to build first.
 */
export type Addon = { key: string; title: string; text: string; icon: 'shield' | 'calendar' | 'search' | 'chart' | 'backup' | 'cart' };

export const ADDONS: Addon[] = [
  { key: 'security', title: 'Security by Palo Alto Networks', text: 'Web firewall, bot and DDoS protection, and threat reports for your site.', icon: 'shield' },
  { key: 'bookings', title: 'Bookings and forms', text: 'Take bookings and enquiries on your site, sent straight to your email.', icon: 'calendar' },
  { key: 'seo', title: 'SEO and Google listing', text: 'Search titles, a sitemap, and your Google Business profile.', icon: 'search' },
  { key: 'analytics', title: 'Visitor analytics', text: 'Simple, privacy-friendly visitor numbers.', icon: 'chart' },
  { key: 'backups', title: 'Daily backups', text: 'Go back to any day from the last 30.', icon: 'backup' },
  { key: 'store', title: 'Online store', text: 'Sell products and gift cards on your site.', icon: 'cart' },
];
