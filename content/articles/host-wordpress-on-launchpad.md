---
title: Host WordPress on Launchpad: setup, speed, email and backups
slug: host-wordpress-on-launchpad
subtitle: Launch a WordPress site from the one-click template, then make it fast, send email reliably, lock it down and know how to restore it.
excerpt: Set up WordPress on Launchpad with one click, then speed it up, connect SMTP email, secure the admin, add your domain and rely on daily backups.
category: wordpress
tags: [wordpress, launchpad, smtp, backups, performance]
seoTitle: Host WordPress on Launchpad: Setup, Speed and Email
seoDescription: Launch WordPress from the Launchpad template, then add caching, image tuning, SMTP email with Premium Email, two-factor login, a custom domain and backups.
publishedAt: 2026-12-04
updatedAt: 2026-12-05
related: [connect-a-custom-domain, cloudflare-cdn-dns-ddos, backups-and-disaster-recovery]
imageAlt: A cream typewriter with terracotta keys beside a mug and a potted plant
---

WordPress is still the quickest way to get a site that non-developers can edit. The hard part has never been installing it. It is everything afterwards: keeping it fast, making sure contact forms actually send email, keeping it patched and knowing you can get it back if something breaks.

This guide is for site owners and freelancers who want WordPress on Launchpad. You will set it up from the one-click template, then work through speed, email, security, backups and your own domain, in roughly the order you will need them.

You don't need to know PHP, and nothing here needs a terminal.

## What the WordPress template gives you

The template creates a WordPress site together with its own MySQL database, using one of your plan's apps. A few details are worth knowing before you start:

- **Your files live in the app's saved folder.** WordPress itself, your themes, plugins and media uploads are kept there and count towards your plan's disk space (5 GB on Starter, 50 GB on Pro).
- **Uploads can be up to 64 MB each.** That covers images, PDFs and short videos. Host long videos on a video platform and embed them.
- **Redeploy keeps your content.** Redeploying rebuilds WordPress on the current version of the template, and your posts, pages, media and settings stay.
- **Backups run daily.** The saved folder and the database are both included.
- **Deleting the app deletes the database.** The confirmation screen says so before you confirm.

## Step by step: set up WordPress

1. In your dashboard, open **Launchpad** and choose **Start from a template** (or **+ New → Start from a template**).
2. Click **WordPress**. That one click creates the app and starts its first deployment.
3. Wait for the status to turn **Live**.
4. On the app's **Overview** tab, click **Open WordPress admin**. You are signed in to your WordPress dashboard.

There is no installer to fill in. The template sets WordPress up on its first start with an admin account made for you, so there is no setup screen for a stranger to find and claim. Your username, email and password are on the app's **Overview** tab (click **Show** to see the password), and the button signs you in without typing it. Each sign-in link works once and only for a couple of minutes.

The full reference is in [Start from a template](/docs/start-from-a-template).

## Make it fast

A WordPress page is built by PHP and the database on every request unless something caches it. Most speed work is about doing less of that, and sending fewer bytes.

**Use a page caching plugin.** WP Super Cache and W3 Total Cache are long-standing options. They save finished pages as static HTML, so most visitors never wait for PHP. Install one, turn on page caching and check that logged-in users still see fresh pages.

**Get images right.** Images are usually the heaviest part of a page.

- Resize photos before uploading. A 6,000-pixel camera image is wasted on a 1,200-pixel column.
- WordPress creates several sizes of each upload and lets the browser pick the right one, so choose sensible sizes under **Settings → Media**.
- WordPress has accepted WebP uploads since version 5.8. WebP files are typically much smaller than JPEGs of similar quality, and image optimisation plugins can convert your library.
- Lazy loading is built in since WordPress 5.5: images further down the page load only as the visitor scrolls. You don't need a plugin for it.

**Run fewer plugins.** Each plugin adds PHP work and often its own CSS and JavaScript to every page. Remove the ones you don't use, and prefer one plugin that does a job well over three that overlap. A lightweight theme helps for the same reason.

**Put Cloudflare in front.** Launchpad doesn't have a CDN of its own, but Cloudflare can cache your images, CSS and JavaScript at locations close to your visitors and absorb abusive traffic. Connect your domain first (see below), keep the record **DNS only** until HTTPS is active, then switch on the proxy and use the **Full (strict)** SSL mode.

![Visitors reach Cloudflare's edge first, which serves cached files and filters attacks before passing requests to the origin](/images/articles/diagrams/cloudflare-proxy.svg "With Cloudflare in front, many requests never reach your WordPress app.")

## Send email that arrives

WordPress can't send email on its own on Launchpad. Until you connect a mailbox, password resets, new-user notices and contact-form messages won't arrive. The fix is an SMTP plugin that sends through a real mailbox.

### Step by step: connect a Premium Email mailbox

1. Create a mailbox for the site, such as one for notifications, with [Premium Email](/premium-email). If your domain uses RemoteGeeks DNS or a connected Cloudflare account, the email DNS records are added for you.
2. In WordPress, go to **Plugins → Add New** and install an SMTP plugin, for example WP Mail SMTP or FluentSMTP.
3. Choose the generic "Other SMTP" option and enter these settings:

| Setting | Value |
|---|---|
| SMTP host | `smtp.titan.email` |
| Port | `465` |
| Encryption | SSL |
| Username | The full mailbox address |
| Password | The mailbox password |

4. Set the **From** address to the same mailbox. Sending from a different address is a common reason mail lands in spam.
5. Use the plugin's test email feature and check that the message arrives.

If test emails send but land in spam, check your domain's SPF, DKIM and DMARC records. [SPF, DKIM and DMARC explained](/resources/spf-dkim-dmarc-explained) walks through them.

## Keep it secure

Launchpad runs each app in its own container on firewalled servers that only accept web traffic. Inside WordPress, the security of your site is mostly in your hands:

- **Use a strong, unique admin password** and avoid usernames like `admin`.
- **Add two-factor sign-in** with a plugin such as Two Factor or Wordfence Login Security.
- **Keep everything updated.** Apply core, theme and plugin updates from **Dashboard → Updates**. Since WordPress 5.5 you can turn on automatic updates for each plugin from the Plugins screen.
- **Limit plugins and themes** to ones you use, from the WordPress.org directory or vendors you trust. Delete inactive ones; deactivated code can still be exploited if it is reachable.
- **Give each person their own account** with the lowest role that does the job.

## Backups and restores

Launchpad backs up the site every day, off the server and encrypted with a key for your account. Each backup contains the saved folder (WordPress, themes, plugins and uploads) and the database. Starter keeps 7 days and Pro keeps 14.

To restore, open the app, go to **Backups**, click **Restore** next to the one you want and confirm. Before restoring, Launchpad backs up the site as it is at that moment, listed as **Before a restore**, so you can undo it. Details are in [Back up and restore](/docs/back-up-and-restore).

Because backups run daily, check when the latest one was taken before a risky change such as a major plugin update. For an extra copy you control, export your content from **Tools → Export** or use a backup plugin that stores copies elsewhere.

## Add your own domain

1. Open the app and go to **Domains**. Add `example.com`, then add `www.example.com` as a second domain so both work.
2. Create the records shown: a TXT record for ownership and an A record (root) or CNAME (subdomain). If the domain is registered with RemoteGeeks and uses our DNS, click **Set up DNS for me**.
3. Press **Check now**. Once the records are found, the HTTPS certificate is issued automatically.
4. In WordPress, go to **Settings → General** and set both **WordPress Address** and **Site Address** to `https://example.com`.

Type that last step carefully. A typo there can stop the admin from loading, and without shell access the simplest way back is restoring the previous backup. The remotegeeks.online address keeps working alongside your domain.

## Common mistakes

- **Leaving email unconfigured.** Password resets silently fail. Fix: set up the SMTP plugin before launch.
- **Uploading full-size photos.** Pages get slow and disk fills up. Fix: resize before uploading and use WebP.
- **Installing plugins to try them and never removing them.** Fix: delete what you don't use.
- **Proxying through Cloudflare before HTTPS is active.** The certificate can't be issued. Fix: keep **DNS only** until it is.
- **Using Cloudflare's Flexible SSL mode.** It often causes redirect loops. Fix: use **Full (strict)**.

## Security notes

- Only the dashboard's **WordPress admin** button opens the setup screen, so finish setup soon after deploying.
- Never install "nulled" (pirated) premium themes or plugins. They are a common way malware gets in.
- Store the admin password in a password manager, and remove accounts for people who no longer need access.

## Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| Contact form or password reset emails never arrive | No SMTP plugin connected | Connect a mailbox as above and send a test |
| "Exceeds the maximum upload file size" | File over 64 MB | Compress it, or host it elsewhere and link to it |
| Visitors see "This site is being set up" | Setup not finished | Click **WordPress admin** in the dashboard and complete it |
| Too many redirects after adding Cloudflare | Flexible SSL mode | Switch to **Full (strict)** |
| Uploads fail with a disk error | Plan disk space used up | Delete unused media and plugins, or move to Pro |

## Frequently asked questions

### Can I choose the PHP version or use WP-CLI?

The template decides the PHP version, and Launchpad doesn't provide SSH access, so WP-CLI isn't available. Everything in this guide works from the WordPress admin.

### Can I move an existing WordPress site here?

Yes, usually with a migration plugin. Bear in mind the 64 MB upload limit: choose a plugin that can split or stream large archives.

### Do I need a security plugin?

Not necessarily. Updates, strong passwords, two-factor sign-in and few plugins do most of the work. A security plugin can add login protection and file change alerts if you want them.

### Does Redeploy update WordPress?

Redeploy rebuilds WordPress on the template's current version and keeps your content. Keep applying updates from **Dashboard → Updates** as they appear.

## Next steps

Your WordPress site is set up, sends email through a real mailbox and is backed up every day. The next steps are your domain, Cloudflare and a regular update routine.

- [Connect a custom domain to your app with free HTTPS](/resources/connect-a-custom-domain)
- [Cloudflare explained: CDN, DNS and DDoS protection](/resources/cloudflare-cdn-dns-ddos)
- [Protect your website from malware and vulnerabilities](/resources/protect-website-from-malware-and-vulnerabilities)
- [Premium Email setup guide](/docs/premium-email)
- Start your site on [Launchpad](/launchpad#pricing).
