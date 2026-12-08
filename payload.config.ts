import path from 'path';
import { fileURLToPath } from 'url';
import sharp from 'sharp';
import { buildConfig, type GlobalConfig } from 'payload';
import { postgresAdapter } from '@payloadcms/db-postgres';
import { nodemailerAdapter } from '@payloadcms/email-nodemailer';
import { Users } from './cms/collections/Users';
import { Customers } from './cms/collections/Customers';
import { Passkeys } from './cms/collections/Passkeys';
import { SocialLogins } from './cms/collections/SocialLogins';
import { Organisations } from './cms/collections/Organisations';
import { Memberships } from './cms/collections/Memberships';
import { Media } from './cms/collections/Media';
import { Articles } from './cms/collections/Articles';
import { NewsletterSubscribers } from './cms/collections/NewsletterSubscribers';
import { ContactSubmissions } from './cms/collections/ContactSubmissions';
import { EarlyAccess } from './cms/collections/EarlyAccess';
import { AuditLog } from './cms/collections/AuditLog';
import { Plans } from './cms/collections/Plans';
import { Coupons } from './cms/collections/Coupons';
import { Services } from './cms/collections/Services';
import { Invoices } from './cms/collections/Invoices';
import { StripeEvents } from './cms/collections/StripeEvents';
import { Tlds } from './cms/collections/Tlds';
import { EmailPlans } from './cms/collections/EmailPlans';
import { PriceHistory } from './cms/collections/PriceHistory';
import { PricingSettings } from './cms/globals/PricingSettings';
import { SupplierSettings } from './cms/globals/SupplierSettings';
import { LaunchpadSettings } from './cms/globals/LaunchpadSettings';
import { SeoSettings } from './cms/globals/SeoSettings';
import { BuildSettings } from './cms/globals/BuildSettings';
import { Orders } from './cms/collections/Orders';
import { OrderItems } from './cms/collections/OrderItems';
import { Domains } from './cms/collections/Domains';
import { SupplierTransactions } from './cms/collections/SupplierTransactions';
import { CloudflareConnections } from './cms/collections/CloudflareConnections';
import { Tickets } from './cms/collections/Tickets';
import { TicketMessages } from './cms/collections/TicketMessages';
import { TicketFiles } from './cms/collections/TicketFiles';
import { launchpadCollections } from './cms/collections/Launchpad';
import { buildCollections } from './cms/collections/Build';
import { everyone, staff } from './cms/access';
import { PAGES } from './lib/cms/pages';
import { fieldsFor } from './lib/cms/schema';
import { revalidateSite } from './cms/revalidate';

const dirname = path.dirname(fileURLToPath(import.meta.url));

/** The site and the customer portal (portal.<domain>) are both trusted origins for cookie sign-in. */
const serverURL = process.env.NEXT_PUBLIC_SERVER_URL || '';
const portalURL = process.env.PORTAL_URL || (serverURL ? serverURL.replace(/^(https?:\/\/)(www\.)?/, '$1portal.') : '');
const trustedOrigins = [
  serverURL,
  portalURL,
  serverURL.includes('://www.') ? serverURL.replace('://www.', '://') : serverURL.replace('://', '://www.'),
  ...(process.env.NODE_ENV !== 'production' ? ['http://localhost:3000', 'http://portal.localhost:3000'] : []),
].filter(Boolean);

/** One global per website page; edits go live by re-rendering the affected page. */
const pageGlobals: GlobalConfig[] = Object.entries(PAGES).map(([slug, page]) => ({
  slug,
  label: page.label,
  admin: { group: 'Website pages' },
  access: { read: everyone, update: staff('content', 'admin') },
  fields: fieldsFor(page.defaults as Record<string, unknown>),
  hooks: {
    afterChange: [
      ({ doc }) => {
        revalidateSite(page.path, slug === 'site-settings');
        return doc;
      },
    ],
  },
}));

export default buildConfig({
  serverURL,
  csrf: trustedOrigins,
  secret: process.env.PAYLOAD_SECRET || '',
  cookiePrefix: 'rg',
  admin: {
    user: Users.slug,
    meta: { titleSuffix: ' — RemoteGeeks', icons: [{ rel: 'icon', type: 'image/png', url: '/images/mark-dark.png' }] },
    importMap: { baseDir: dirname },
    components: { beforeDashboard: ['@/components/admin/Dashboard#Dashboard'], afterNavLinks: ['@/components/admin/PlanLinks#PlanLinks'] },
  },
  collections: [Customers, Passkeys, SocialLogins, Organisations, Memberships, Services, Domains, CloudflareConnections, Orders, OrderItems, Plans, Coupons, Invoices, StripeEvents, Tickets, TicketMessages, TicketFiles, Tlds, EmailPlans, PriceHistory, SupplierTransactions, ContactSubmissions, EarlyAccess, NewsletterSubscribers, ...launchpadCollections, ...buildCollections, Articles, Media, Users, AuditLog],
  globals: [PricingSettings, SupplierSettings, LaunchpadSettings, BuildSettings, ...pageGlobals, SeoSettings],
  db: postgresAdapter({
    pool: { connectionString: process.env.DATABASE_URI || '' },
    // Schema changes always go through /migrations (dev and production alike):
    //   npm run migrate:create -- <name>  →  npm run migrate
    push: false,
  }),
  email: nodemailerAdapter({
    defaultFromAddress: process.env.EMAIL_FROM_ADDRESS || 'no-reply@example.com',
    defaultFromName: process.env.EMAIL_FROM_NAME || 'RemoteGeeks',
    transportOptions: {
      host: process.env.SMTP_HOST || '127.0.0.1',
      port: Number(process.env.SMTP_PORT || 1025),
      secure: Number(process.env.SMTP_PORT) === 465,
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
    },
  }),
  sharp,
  typescript: { outputFile: path.resolve(dirname, 'cms/payload-types.ts') },
});
