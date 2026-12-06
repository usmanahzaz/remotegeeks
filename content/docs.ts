/**
 * Documentation content. Each guide has its own address: /docs/<slug>.
 * In text, `**double asterisks**` render bold and `[label](/path)` renders a link.
 * Guides describe what the portal does today: when a screen changes, change its guide in the same release.
 */

/** A token inside a code block; `tone` picks a highlight colour. */
export type CodeToken = string | { text: string; tone: 'comment' | 'value' };
export type CodeLine = CodeToken[];

export type DocBlock =
  | { type: 'heading'; id: string; text: string }
  | { type: 'text'; text: string }
  | { type: 'steps'; items: string[] }
  | { type: 'code'; lines: CodeLine[] }
  | { type: 'tip'; label: string; text: string };

export type DocPage = {
  slug: string;
  section: string;
  title: string;
  lede: string;
  /** "On this page" entries; `id` matches a heading block. */
  toc: { id: string; label: string }[];
  blocks: DocBlock[];
};

export type DocNavItem = { label: string; page: string };
export type DocNavGroup = { name: string; items: DocNavItem[] };

const h = (id: string, text: string): DocBlock => ({ type: 'heading', id, text });
const p = (text: string): DocBlock => ({ type: 'text', text });
const steps = (...items: string[]): DocBlock => ({ type: 'steps', items });
const tip = (text: string, label = 'Good to know'): DocBlock => ({ type: 'tip', label, text });
/** A guide; "On this page" is built from its headings. */
function guide(slug: string, section: string, title: string, lede: string, blocks: DocBlock[]): DocPage {
  const toc = blocks.flatMap((b) => (b.type === 'heading' ? [{ id: b.id, label: b.text }] : []));
  return { slug, section, title, lede, toc, blocks };
}

const pages: DocPage[] = [
  /* ---------------- Deploy (Launchpad) ---------------- */
  guide('deploy-your-first-app', 'Deploy', 'Deploy your first app', 'From a GitHub repository to a live address with HTTPS, usually in about a minute.', [
    h('choose-a-plan', 'Choose a plan'),
    p('Launchpad needs a plan before anything can be deployed. Open **Launchpad** in your dashboard and pick **Starter** (one app) or **Pro** (five apps). You can switch plans later from the same page.'),
    h('connect-github', 'Connect GitHub'),
    steps(
      'On the Launchpad board choose **Deploy from GitHub** (or **+ New → GitHub repository** if you already have an app).',
      'Click **Connect GitHub**. GitHub asks which repositories RemoteGeeks may read: all of them, or only the ones you pick.',
      'You come back to the board with your repositories listed.',
    ),
    tip('We only read your code. You can add or remove repositories on GitHub at any time, and changing your GitHub password does not disconnect anything.'),
    h('deploy', 'Deploy a repository'),
    p('Click **Deploy** next to a repository. Launchpad reads the code, works out the framework, the build and start commands and the port, and starts the first deployment. There is nothing to fill in.'),
    p('The app’s page opens while it builds. When the status turns **Live**, the address at the top of the page (ending in remotegeeks.online) opens your app over HTTPS.'),
    tip('Want to check the build settings and variables before the first deployment? Use **Step-by-step setup** at the bottom of the repository list.'),
    h('updates', 'Every push goes live'),
    p('Each push to the branch you deployed starts a new deployment automatically. Turn this off under **Settings → Deploy automatically on every push**, and use **Redeploy** when you want to publish by hand.'),
    h('variables', 'Variables and secrets'),
    p('Add API keys and other settings under **Variables**. They are stored encrypted and handed to your app when it starts. After changing them, press **Redeploy now** on the banner that appears.'),
    h('when-something-breaks', 'When a deployment fails'),
    p('Open the failed deployment under **Deployments** to read the build log; the reason is summarised at the top in plain words. The version that was live before keeps running. To go back to an earlier version on purpose, open it under **Deployments** and choose **Roll back**.'),
  ]),
  guide('upload-files', 'Deploy', 'Deploy by uploading files', 'No GitHub needed: upload a zip of your site or app and Launchpad builds it.', [
    h('what-works', 'What you can upload'),
    steps(
      '**Static sites**: an index.html at the top of the zip.',
      '**Node apps**: a package.json with a "start" script. Next.js, React, Vue and Express are recognised.',
      '**Python apps**: a requirements.txt, plus a file called Procfile with one line that starts the app, for example `web: python app.py`.',
    ),
    p('The zip can be up to 50 MB. Leave out node_modules and build output: Launchpad installs and builds for you.'),
    h('upload', 'Upload and deploy'),
    steps(
      'On the Launchpad board choose **Upload files** (or **+ New → Upload files**).',
      'Choose your .zip file and give the app a name.',
      'Click **Upload and deploy**. The app’s page opens while it builds.',
    ),
    h('secrets', 'Files that are not uploaded'),
    p('Files named .env are left out on purpose, because secrets don’t belong in a build. Add those values under **Variables** instead. The page tells you which files were skipped.'),
    tip('If your zip contains its own Dockerfile, Launchpad ignores it and builds the project the usual way when it recognises it. A project that only works with its Dockerfile should be deployed from GitHub.'),
    h('new-version', 'Publish a new version'),
    p('Open the app and use **Upload new version** on the Overview tab. The new zip replaces the code and a deployment starts. Your variables, address and domains stay as they are.'),
  ]),
  guide('start-from-a-template', 'Deploy', 'Start from a template', 'Put WordPress, n8n, Uptime Kuma or a starter project online with one click.', [
    h('pick-one', 'Pick a template'),
    steps(
      'On the Launchpad board choose **Start from a template** (or **+ New → Start from a template**).',
      'Click the template you want. That one click creates the app and starts its first deployment.',
    ),
    p('A template uses one of your plan’s apps. If a template can’t be deployed right now, its card says why (for example, your plan’s apps are all in use).'),
    h('signing-in', 'Signing in to a ready-made app'),
    p('WordPress, n8n and Uptime Kuma set themselves up on the first start with an owner account made for you, so there is no setup screen for anyone else to find. When the status turns **Live**, the app’s Overview tab shows that account: the sign-in page, your username or email, and the password (click **Show**). The **Open … admin** button signs you straight in, without typing the password.'),
    tip('The button’s sign-in link works once and only for a couple of minutes, so it’s safe even if someone sees it later.'),
    h('wordpress', 'WordPress'),
    p('The WordPress template creates the site together with its own database. Themes, plugins and uploads are kept in the app’s saved folder and count towards your plan’s disk space. Uploads can be up to 64 MB each. **Redeploy** rebuilds WordPress on the current version of the template; your content stays.'),
    tip('WordPress can’t send email on its own yet, so password-reset and contact-form emails won’t arrive until you install a mail plugin and connect it to a mailbox, such as one from Premium Email.', 'Email from WordPress'),
    h('n8n', 'n8n'),
    p('n8n connects your apps with workflows you build by dragging blocks together. Your workflows, saved credentials and run history are kept in the app’s saved folder and are in the daily backups. Webhooks use the app’s address; if you add your own domain, change the **WEBHOOK_URL** variable to it and redeploy.'),
    p('You sign in to n8n with your email. To change the password, change the **N8N_OWNER_PASSWORD** variable on the Variables tab and redeploy: n8n keeps the owner account in step with it. n8n needs a plan with at least 1 GB of memory per app.'),
    h('uptime-kuma', 'Uptime Kuma'),
    p('Uptime Kuma checks your websites and services every minute or so and tells you, by email, Slack, Telegram and many others, when one stops answering. It can also show a public status page. Its settings and history are kept in the app’s saved folder and are in the daily backups.'),
    p('If you change the password inside Uptime Kuma, the one shown in your dashboard stops working, but the **Open Uptime Kuma admin** button still signs you in.'),
    h('starters', 'Starter projects'),
    p('**Landing page**, **Next.js site** and **Python API** are small working projects. After deploying one, download its files from the link on the app’s Overview tab, change them, and publish with **Upload new version**.'),
    h('delete', 'Deleting a template app'),
    p('Deleting a template app deletes everything it saved: WordPress’s database, n8n’s workflows and Uptime Kuma’s monitors. The confirmation screen says so before you confirm.'),
  ]),
  guide('use-your-own-domain', 'Deploy', 'Use your own domain', 'Point a domain you own at your app. HTTPS is set up for you.', [
    h('add', 'Add the domain'),
    steps(
      'Open the app and go to **Domains**.',
      'Type the address you want, for example `shop.example.com` or `example.com`, and add it.',
      'Launchpad shows the DNS records to create.',
    ),
    p('Custom domains are included on paid plans. Your app’s original address keeps working alongside.'),
    h('records', 'Create the DNS records'),
    p('Two records are needed: a **TXT** record that proves the domain is yours, and one that sends visitors to your app (a **CNAME** for an address like shop.example.com, an **A** record for the root domain).'),
    p('If the domain is registered with RemoteGeeks and uses our DNS, click **Set up DNS for me** and the records are added for you. Otherwise add them at your DNS provider; **Where do I add these?** has the path for Cloudflare, GoDaddy and Namecheap.'),
    tip('On Cloudflare, set the record to **DNS only** (grey cloud) until HTTPS is active.'),
    h('check', 'Check and go live'),
    p('Press **Check now**. Once both records are found, the HTTPS certificate is issued automatically and the domain starts serving your app. DNS changes can take a while to reach everyone, so a check that fails right after you add the records often passes a little later.'),
    tip('Visitors often type the www address too. Add `www.example.com` as a second domain so both work.'),
  ]),
  guide('back-up-and-restore', 'Deploy', 'Back up and restore', 'Your app’s files and databases are copied off the server every day. Put them back with one click.', [
    h('what', 'What is backed up'),
    p('Every day we copy each app’s saved files (its `/data` folder, which is where WordPress keeps themes, plugins and uploads) and the PostgreSQL and MySQL databases connected to it. The copies are encrypted with a key of your own account and stored separately from the server your apps run on.'),
    p('Your code isn’t in the backups, because it doesn’t need to be: it is rebuilt from GitHub, your uploaded files or the template on every deploy. Redis isn’t backed up either; it holds caches and queues, not data you would restore.'),
    h('how-long', 'How long backups are kept'),
    p('Starter keeps the last 7 days and Pro the last 14. The newest backup is always kept. Open the app and go to **Backups** to see the list, with the date, what each backup contains and its size.'),
    tip('An app that keeps no files and has no database has nothing to back up, so no backups appear for it. A plain static site or an API without a database is in that position: redeploying it brings it back.'),
    h('restore', 'Restore a backup'),
    steps(
      'Open the app and go to **Backups**.',
      'Click **Restore** next to the backup you want, read what will be replaced, and click **Restore this backup**.',
      'The app stops for a moment while its files and database are put back, then starts again. The page shows **Restored** when it is done.',
    ),
    tip('Before restoring, we back up the app as it is at that moment. It appears in the list as **Before a restore**: restore that one to undo.', 'You can undo a restore'),
    p('If a restore can’t go ahead, for example because a database connected to the app isn’t running, nothing is changed and the page says why.'),
    h('deleting', 'When you delete an app'),
    p('Deleting an app removes its backups from the list straight away. The copies themselves are removed from storage after the same number of days your plan keeps backups.'),
  ]),
  guide('use-claude-with-launchpad', 'Deploy', 'Use Claude with Launchpad', 'Connect Claude to your RemoteGeeks account and deploy, debug and manage your apps by asking in plain words.', [
    h('what', 'What you can do'),
    p('Once connected, Claude can put a project online, follow the build, read logs, explain why a deploy failed, set environment variables, connect your domain and roll back. Everything it does uses your RemoteGeeks account and shows up in the app’s **Activity** tab. A Launchpad plan is needed to deploy.'),
    h('claude-app', 'Connect Claude (web and desktop)'),
    steps(
      'In Claude, open **Settings → Connectors** and choose **Add custom connector**. On Team and Enterprise plans an owner adds it once under **Organization settings → Connectors**, then everyone connects with their own account.',
      'Name it `RemoteGeeks Launchpad` and paste this URL: `https://portal.remotegeeks.com/api/launchpad/mcp`',
      'Click **Connect**. A RemoteGeeks page opens: sign in, choose the account, tick what Claude may do and click **Allow**.',
    ),
    tip('You choose the permissions: see your apps and logs; deploy, restart, stop and roll back; change variables and settings; add and remove domains. Untick anything you don’t want Claude to do.'),
    h('claude-code', 'Connect Claude Code'),
    p('Install the RemoteGeeks plugin, which adds the connection plus two shortcuts (`/remotegeeks-launchpad:deploy` and `/remotegeeks-launchpad:fix-deploy`):'),
    {
      type: 'code',
      lines: [
        ['claude plugin marketplace add Remote-Geeks/remotegeeks-claude-plugin'],
        ['claude plugin install remotegeeks-launchpad@remotegeeks'],
      ],
    },
    p('Then type `/mcp` in Claude Code, choose **remotegeeks-launchpad** and sign in. Prefer no plugin? Add the connection on its own: `claude mcp add --transport http remotegeeks-launchpad https://portal.remotegeeks.com/api/launchpad/mcp`.'),
    h('examples', 'Things to ask'),
    steps(
      '“Deploy this folder to Launchpad and give me the link.”',
      '“My last deploy of store-7k2 failed. Find out why and fix it.”',
      '“Add my Stripe secret key to the shop app and redeploy.”',
      '“Connect shop.example.com to my store app and tell me which DNS records to add.”',
      '“The site broke after the last deploy. Roll back to the previous version.”',
    ),
    tip('Claude asks you before anything that takes a site offline or replaces what is live, such as stopping an app or rolling back. It never sees your variables’ values: they are listed by name only.'),
    h('disconnect', 'See or disconnect Claude'),
    p('In your dashboard open **Launchpad → + New → From your AI tool**. Under **Connected apps** you see every connection, what it may do and when it was last used, with a **Disconnect** button. You can also remove the connector in Claude’s settings.'),
  ]),
  guide('deploy-from-your-ai-tool', 'Deploy', 'Deploy from your AI tool', 'Let Claude Code, Cursor or another AI tool deploy and manage your apps for you.', [
    h('connect', 'Connect your tool'),
    steps(
      'In your dashboard open **Launchpad → + New → From your AI tool**.',
      'Create a token and choose what it may do: read apps and logs, deploy and roll back, change variables and settings, add and remove domains.',
      'Copy the setup steps shown for your tool. The token is already filled in.',
    ),
    tip('The token is shown once. If you lose it, delete it and create a new one. Only account owners and developers can create tokens.'),
    h('what-it-can-do', 'What it can do'),
    p('Once connected, ask in plain words: “deploy this folder”, “why did the last deploy fail?”, “add the STRIPE_KEY variable”, “roll back to yesterday’s version”. The tool can only do what the token allows, and everything it does shows up in the app’s **Activity** tab.'),
    h('sign-in', 'Tools that support sign-in'),
    p('Some tools connect with **Sign in with RemoteGeeks** instead of a token: you approve the connection on a RemoteGeeks screen and can disconnect it from the same page later.'),
  ]),

  /* ---------------- Domains ---------------- */
  guide('buy-a-domain', 'Domains', 'Buy a domain', 'Search for a name, check out, and it is registered to you in minutes.', [
    h('search', 'Search for a name'),
    steps(
      'Type a name on the [Domains](/domains) page and press **Search**, or open **Domains** in your dashboard.',
      'Results show each ending as **Available** or **Taken**, with the price for the first year and what it renews at.',
      'Click **Add** on the ones you want (up to 10), then **Checkout**.',
    ),
    p('You need to be signed in to see results, and only account owners and billing members can place orders.'),
    h('checkout', 'Check out'),
    steps(
      '**Your domains**: choose how many years to register each name for.',
      '**Domain owner**: the name and contact details the domain is registered to. They are prefilled from your last order.',
      '**Settings**: use RemoteGeeks DNS or your own nameservers, and keep **WHOIS privacy** on (it is free) to keep your contact details out of the public register.',
      'Accept the terms and click **Continue to payment**. You pay by card on a secure payment page.',
    ),
    tip('A few endings (including .us, .ca, .eu, .de and .au) need extra paperwork we can’t take online yet. Contact support to order one of those.'),
    h('after-payment', 'After you pay'),
    p('The order page shows the progress: **Payment received**, **Registering**, **Ready**. Most domains are ready within minutes. You can download a receipt from the same page.'),
    h('renewals', 'Renewals'),
    p('Auto-renew is on by default. The card you paid with is charged 30 days before the domain expires, and we email you if a payment fails. You can switch auto-renew off, or renew early for more years, from the domain’s page.'),
  ]),
  guide('transfer-a-domain', 'Domains', 'Transfer a domain to RemoteGeeks', 'Move a domain you already own. The transfer price includes one more year.', [
    h('before', 'Before you start'),
    steps(
      'Unlock the domain at your current registrar.',
      'Ask them for the transfer code (also called an auth or EPP code).',
    ),
    h('order', 'Order the transfer'),
    steps(
      'Open **Domains** in your dashboard and choose the **Transfer** tab.',
      'Enter the full domain and click **Check**. A domain that can move shows **Ready to transfer**.',
      'Add it, go to **Checkout** and paste the transfer code when asked.',
      'Complete the owner details and pay.',
    ),
    h('timing', 'How long it takes'),
    p('Most transfers finish within 5 to 7 days. Your current registrar may email you to approve the move; approving it speeds things up. The domain shows **Transferring** in your dashboard until it arrives, and your website and email keep working during the move as long as you don’t change the nameservers.'),
  ]),
  guide('manage-a-domain', 'Domains', 'Manage DNS and settings', 'DNS records, nameservers, renewals and protection for a domain you own.', [
    h('nameservers', 'Nameservers'),
    p('A domain uses either **RemoteGeeks DNS** or **Custom nameservers** (at least two). Change this on the domain’s page and click **Save nameservers**. A change can take a few hours to reach everyone.'),
    h('dns-records', 'DNS records'),
    p('When the domain uses RemoteGeeks DNS, or a Cloudflare account you have connected, you can edit its records on the domain’s page: **A**, **AAAA**, **CNAME**, **MX** and **TXT**. Enter the name, the value (for MX, the mail server and its priority) and click **Add**.'),
    tip('With custom nameservers, records are managed at your DNS provider, not here.'),
    h('protection', 'Protection'),
    steps(
      '**Transfer lock** stops the domain being moved to another registrar. Keep it on unless you are transferring away.',
      '**WHOIS privacy** keeps your contact details out of the public register. It is free.',
    ),
    h('renew', 'Renewing'),
    p('**Auto-renew** charges your saved card 30 days before expiry. To add time yourself, choose the number of years and click **Renew now**; the time is added to the current expiry date.'),
    tip('If a domain expires, contact support as soon as you can: it can usually be restored for a while before it is released to the public.', 'Expired domains'),
    h('transfer-away', 'Moving a domain away'),
    p('Account owners can reveal the transfer code with **Show transfer code**. Switch the transfer lock off first, then give the code to your new registrar.'),
  ]),

  /* ---------------- Email ---------------- */
  guide('premium-email', 'Email', 'Set up Premium Email', 'Professional mailboxes on your own domain, powered by Titan.', [
    h('choose', 'Choose a plan'),
    p('The [Premium Email](/premium-email) page compares the plans; they differ in storage per mailbox and in extras. Prices are per mailbox, billed yearly or monthly. Click **Choose plan** on the one you want.'),
    h('order', 'Order'),
    steps(
      '**Choose a plan** and the billing period.',
      '**Domain and mailboxes**: pick a domain in your account, or enter one you own elsewhere, and set the number of mailboxes.',
      'Accept the terms and click **Continue to payment**.',
    ),
    p('Don’t have a domain yet? [Buy one first](/docs/buy-a-domain), then come back. Each domain can have one email plan, and only account owners and billing members can place orders.'),
    h('dns', 'Connect your domain'),
    p('Setup takes a minute or two. After that, mail needs DNS records on your domain so messages reach the new mailboxes.'),
    steps(
      '**Domain on RemoteGeeks DNS, or a connected Cloudflare account**: the records are added for you automatically.',
      '**Domain managed elsewhere**: click **View DNS instructions**, add the records shown (two MX records and an SPF record) at your DNS provider, then click **Scan DNS again**.',
    ),
    tip('If the domain already receives mail somewhere else, we don’t touch its mail records on our own. Use **Add DNS records** and tick the box to replace your current mail servers when you are ready to switch.'),
    p('The setup tracker on the page shows where you are, from **Email provisioned** to **Ready to use**. We email you when it is ready.'),
    h('mailboxes', 'Create mailboxes'),
    p('Open **Manage mailboxes** to create addresses, set their passwords and add aliases. This opens the Titan control panel inside your dashboard; account owners and developers can use it.'),
    h('sign-in', 'Read your mail'),
    p('Use **Open webmail** to sign in from a browser, the Titan Mail app on your phone, or any mail app with these settings:'),
    {
      type: 'code',
      lines: [
        [{ text: '# incoming (IMAP)', tone: 'comment' }],
        ['imap.titan.email   port 993   SSL/TLS'],
        [{ text: '# outgoing (SMTP)', tone: 'comment' }],
        ['smtp.titan.email   port 465   SSL/TLS'],
      ],
    },
    h('change', 'Add or remove mailboxes'),
    p('Under **Change the number of mailboxes**, set the new number and click **Update**. You are charged or credited for the rest of the billing period. To cancel, go to **Billing → Subscriptions → Cancel**; the plan runs until the end of the period you paid for.'),
  ]),
  guide('google-workspace', 'Email', 'Set up Google Workspace', 'Gmail on your domain with Drive, Meet and Docs, billed through RemoteGeeks.', [
    h('choose', 'Choose a plan'),
    p('The [Google Workspace](/google-workspace) page compares the editions side by side. Prices are per user. Monthly plans can add or remove users at any time; yearly plans are a one-year commitment. Click **Get started** on the edition you want.'),
    h('order', 'Order'),
    steps(
      '**Choose a plan** and monthly or yearly billing.',
      '**Domain and users**: pick a domain in your account, or enter one you own elsewhere, and set the number of users.',
      '**Your Google admin account**: the admin address (for example admin@yourdomain.com), your name, and a backup email outside this domain.',
      'Accept the terms and click **Continue to payment**.',
    ),
    tip('You don’t choose a password here. Google sends the sign-in details for the admin account to the backup email.'),
    h('verify', 'Verify your domain with Google'),
    steps(
      'When the order shows **Ready**, click **Set up Google Workspace**, then **Open Google Admin** and sign in with the details Google emailed you.',
      'Google asks you to prove you own the domain and gives you a verification value.',
      'If your domain uses RemoteGeeks DNS or a connected Cloudflare account, paste that value into **Verify your domain with Google** on our page and click **Add it to my DNS**. Otherwise add it as a TXT record at your DNS provider.',
      'Go back to Google Admin and press **Verify**.',
    ),
    h('gmail', 'Switch on Gmail'),
    p('Mail reaches Gmail once your domain’s mail records point to Google. On RemoteGeeks DNS or a connected Cloudflare account the records are added for you; otherwise click **View DNS instructions**, add the records shown, then **Scan DNS again**.'),
    tip('Moving from another mail provider? Create your users in Google first, then switch the mail records, so no message arrives at an address that doesn’t exist yet.'),
    h('users', 'Add your people'),
    p('Create each person’s account in Google Admin under **Directory → Users**. The number of accounts can’t exceed the users you pay for: to add more, raise the number under **Users and billing** in your dashboard and click **Update**.'),
    p('On yearly plans users can be added but not removed until renewal; that is Google’s rule.'),
    h('cancel', 'Cancelling'),
    p('Use **Request cancellation** on the Workspace page and our team completes it with you. Export anything you need first: Google removes the data after a Workspace account is cancelled.'),
  ]),

  /* ---------------- Account ---------------- */
  guide('two-step-sign-in', 'Account', 'Turn on two-step sign-in', 'Ask for a code as well as your password, so a stolen password isn’t enough to get into your account.', [
    h('choose', 'Choose how to get codes'),
    p('Open **Account Settings** in your dashboard and find **Two-step sign-in**. There are two ways to get your code:'),
    steps(
      '**Authenticator app** (recommended): a free app on your phone shows a new 6-digit code every 30 seconds. Google Authenticator, Microsoft Authenticator, 1Password and similar apps all work, even without signal.',
      '**Email codes**: we email you a 6-digit code each time you sign in. Easier to set up, but only as safe as your email account.',
    ),
    h('app', 'Set up an authenticator app'),
    steps(
      'Click **Set up app**. A QR code appears.',
      'In your authenticator app, add an account and scan the QR code. Can’t scan it? Type the key shown next to it instead.',
      'Enter the 6-digit code the app shows and click **Turn on**.',
    ),
    h('email', 'Use email codes'),
    steps(
      'Click **Use email codes**. We send a code to your account’s email address.',
      'Enter the code and click **Turn on**.',
    ),
    h('recovery', 'Save your recovery codes'),
    p('When two-step sign-in turns on, you get 10 recovery codes. Each one lets you sign in once if you lose your phone or can’t get your code. Copy or download them and keep them somewhere safe, such as a password manager. You won’t see them again.'),
    p('Ran out, or think someone saw them? Click **New recovery codes**. The old ones stop working.'),
    tip('Turning two-step sign-in on signs you out on every other device. Sign in there again with your password and a code.'),
    h('sign-in', 'Signing in'),
    p('Sign in with your email and password as usual. Then enter the code from your app or from the email. Codes work once. After 5 wrong codes, wait 15 minutes before trying again.'),
    p('Even quicker: [add a passkey](/docs/sign-in-with-a-passkey) and sign in with your fingerprint or face, with no password or code.'),
    p('Lost your phone? Choose **Use a recovery code** on the code screen.'),
    h('turn-off', 'Turn it off'),
    p('Click **Turn off** and enter a current code or a recovery code. We email you whenever two-step sign-in is turned on or off, or a recovery code is used.'),
    tip('Lost your phone and your recovery codes? [Contact support](/contact). We check who you are before we turn two-step sign-in off for you.', 'Locked out?'),
  ]),
  guide('sign-in-with-a-passkey', 'Account', 'Sign in with a passkey', 'Use your fingerprint, face or phone screen lock instead of a password and a code.', [
    h('what', 'What a passkey is'),
    p('A passkey is a sign-in key that lives on your phone, computer or password manager. You unlock it the way you unlock your device. There is nothing to type, nothing to remember, and a fake website can’t steal it.'),
    p('Passkeys work on iPhone, iPad and Mac (saved in iCloud Keychain), Android and Chrome (saved in Google Password Manager), Windows Hello, and password managers such as 1Password.'),
    h('add', 'Add a passkey'),
    steps(
      'Open **Account Settings** in your dashboard and find **Passkeys**.',
      'Click **Add a passkey** and enter your password to confirm it’s you.',
      'Your browser asks you to use your fingerprint, face or screen lock. Follow its steps.',
    ),
    p('The passkey appears in the list with the device it was made on. We email you whenever a passkey is added.'),
    tip('Add a passkey on each device you use, or keep it in a password manager that syncs, so you’re never left without one.'),
    h('sign-in', 'Sign in with it'),
    p('On the sign-in page, choose **Sign in with a passkey** and unlock it when your device asks. You don’t need your password or a two-step code: the passkey already proves both.'),
    p('If two-step sign-in is on and you signed in with your password, you can also choose **Use a passkey** on the code screen instead of entering a code.'),
    h('remove', 'Remove a passkey'),
    p('Lost a device or don’t use one any more? Click **Remove** next to its passkey in **Account Settings**. It stops working straight away. If you can’t sign in at all, [contact support](/contact).'),
  ]),
];

export const docs = {
  hero: {
    eyebrow: 'Documentation',
    title: 'Build, deploy and host.',
    titleAccent: 'Step by step.',
    searchLabel: 'Search documentation',
    searchPlaceholder: 'Search the docs…',
    searchShortcut: '/',
  },

  breadcrumbRoot: 'Docs',
  navLabel: 'Docs',
  tocTitle: 'On this page',
  defaultPage: 'deploy-your-first-app',

  nav: [
    {
      name: 'Deploy',
      items: [
        { label: 'Deploy your first app', page: 'deploy-your-first-app' },
        { label: 'Upload files', page: 'upload-files' },
        { label: 'Start from a template', page: 'start-from-a-template' },
        { label: 'Use your own domain', page: 'use-your-own-domain' },
        { label: 'Back up and restore', page: 'back-up-and-restore' },
        { label: 'Use Claude with Launchpad', page: 'use-claude-with-launchpad' },
        { label: 'Deploy from your AI tool', page: 'deploy-from-your-ai-tool' },
      ],
    },
    {
      name: 'Domains',
      items: [
        { label: 'Buy a domain', page: 'buy-a-domain' },
        { label: 'Transfer a domain', page: 'transfer-a-domain' },
        { label: 'Manage DNS and settings', page: 'manage-a-domain' },
      ],
    },
    {
      name: 'Email',
      items: [
        { label: 'Premium Email', page: 'premium-email' },
        { label: 'Google Workspace', page: 'google-workspace' },
      ],
    },
    {
      name: 'Account',
      items: [
        { label: 'Two-step sign-in', page: 'two-step-sign-in' },
        { label: 'Sign in with a passkey', page: 'sign-in-with-a-passkey' },
      ],
    },
  ] satisfies DocNavGroup[],

  pages,

  search: {
    emptyTitle: 'No matching pages',
    emptyText: 'Try a different word, or browse all topics.',
    clear: 'Clear search',
  },

  feedback: {
    question: 'Was this page helpful?',
    yes: 'Yes',
    no: 'No',
    thanks: 'Thanks for the feedback.',
    support: { label: 'Still stuck? Contact support', href: '/contact' },
  },
};
