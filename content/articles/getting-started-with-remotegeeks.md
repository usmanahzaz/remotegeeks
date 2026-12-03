---
title: Getting started with RemoteGeeks: your account, plans and first project
slug: getting-started-with-remotegeeks
subtitle: A plain tour of the dashboard, what each product is for, which Launchpad plan to pick and the order to set things up in.
excerpt: Create your account, learn what Launchpad, domains and business email each do, choose between Starter and Pro, and set up a new project in a sensible order.
category: getting-started
tags: [getting-started, launchpad, domains, business-email, billing]
seoTitle: Getting Started with RemoteGeeks: Account, Plans, First App
seoDescription: New to RemoteGeeks? Set up your account, understand each product, choose between Launchpad Starter and Pro, and launch your first project in the right order.
publishedAt: 2026-12-04
updatedAt: 2026-12-04
reviewedAt: 2026-12-04
related: [your-first-launchpad-deployment, connect-a-custom-domain, google-workspace-vs-premium-email]
imageAlt: A small cream rocket model on a terracotta pedestal beside a potted olive plant
---

This guide is for anyone who has just signed up to RemoteGeeks, or is about to, and wants to know how the pieces fit together before spending money. It covers the account and dashboard, what each product is for, how to choose a Launchpad plan without overbuying, and the order in which to set up a new project so nothing waits on anything else.

By the end you will know which products you need for your project, which plan fits it today, and the four steps that take you from an idea to a live app on your own domain with working email.

## Your account and the dashboard

Everything you buy from RemoteGeeks lives in one dashboard, the portal at portal.remotegeeks.com. Apps, domains, mailboxes and Google Workspace subscriptions all sit side by side, and they share one account, one saved card and one billing page.

Creating an account takes a couple of minutes: sign up, then open the confirmation link we email you. You need a confirmed email address before your first Launchpad deployment, so do this straight away rather than when you are ready to ship.

The dashboard is organised by product. **Launchpad** holds your apps and databases, **Domains** holds the names you have registered or transferred, and the email products each have their own page with a setup tracker. Accounts can have more than one member: only account owners and billing members can place orders, which is worth knowing if a colleague cannot see a checkout button.

## What each product is for

RemoteGeeks sells four products from the dashboard, plus a larger hosting offering through our sales team. Most projects need two or three of them, not all five.

| Product | What it does | You need it when |
|---|---|---|
| Launchpad | Builds and runs your website or app from GitHub, a zip file or a template | You have code (or want WordPress) to put online |
| Domains | Registers or transfers names like example.com, with DNS editing | You want your own address instead of the default one |
| Premium Email | Mailboxes on your domain, powered by Titan | You want professional email at a modest per-mailbox price |
| Google Workspace | Gmail, Drive, Meet and Docs on your domain | Your team already works in Google's tools |
| Cloud Hosting | Larger, tailored infrastructure | Your needs go beyond Launchpad plans |

### Launchpad

[Launchpad](/launchpad) is app hosting. You connect a GitHub repository, upload a zip, or pick a template such as WordPress, and Launchpad works out how to build and run it. Every app gets an address ending in remotegeeks.online with HTTPS from the first deploy, and you can add your own domain later. Managed PostgreSQL, MySQL and Redis databases are available alongside your apps, and each app has an AI assistant that reads its logs and explains failed deploys.

### Domains

The [Domains](/domains) product lets you search for and register names, or transfer one you already own (a transfer takes five to seven days and includes another year). WHOIS privacy is free, transfer lock and auto-renew are on by default, and you can edit A, AAAA, CNAME, MX and TXT records on RemoteGeeks DNS. Auto-renew charges your card 30 days before the domain expires.

### Premium Email and Google Workspace

Both give you addresses on your own domain. [Premium Email](/premium-email) is a mailbox service powered by Titan, priced per mailbox, with webmail, a mobile app and standard IMAP and SMTP access. [Google Workspace](/google-workspace) is priced per user and brings Gmail plus Google's collaboration tools, billed through RemoteGeeks. If you are unsure which fits, read [Google Workspace vs Premium Email](/resources/google-workspace-vs-premium-email).

### Cloud Hosting

[Cloud Hosting](/cloud-hosting) is a separate, larger offering for workloads that need more than a Launchpad plan provides. Its plans are arranged through a conversation with our team rather than bought from the dashboard.

## Choosing between Starter and Pro

Launchpad needs a plan before anything can be deployed. There is no free tier or trial, so it pays to pick the right one first. Both plans include HTTPS, logs, rollbacks, custom domains, daily backups and the AI assistant. You can switch plans later from the Launchpad page, and yearly billing is available on both.

| | Starter | Pro |
|---|---|---|
| Price | $9.99/month | $29.99/month |
| Apps | 1 | 5 |
| Managed databases | 1 | 5 |
| Disk | 5 GB | 50 GB |
| AI assistant | 100 requests/month | 500 requests/month |
| Backups kept | 7 days | 14 days |

Pro also gives each app more power to work with, which matters for heavier builds and busier apps.

### When Starter is enough

Starter suits one website or one app with one database: a portfolio, a small business site, a single API, a side project or a modest WordPress site. If your project is one thing that runs in one place, start here. Upgrading is a plan change, not a migration.

### When to choose Pro

Choose Pro when any of these is true:

- You need more than one app, for example a frontend and a separate API, or a second app you use as a staging copy before changes reach the live site.
- You need more than one database, such as PostgreSQL for data plus Redis for caching or queues.
- Your site stores a lot of files, such as a WordPress media library that will grow beyond a few gigabytes.
- Builds run out of memory on Starter, which shows up as a plain-language failure in the deployment log.
- You want two weeks of backups rather than one.

## Step by step: a sensible order for a new project

The order below avoids waiting. Domain registration and DNS changes take time to settle, so start them first and let them run while you work on the app.

1. **Register or transfer your domain.** Search on the [Domains](/domains) page and check out, or start a transfer with the auth code from your current registrar. Keep RemoteGeeks DNS selected unless you have a reason to use your own nameservers: it lets us add records for you later. The [buy a domain guide](/docs/buy-a-domain) walks through checkout.
2. **Choose a Launchpad plan and deploy your app.** Pick Starter or Pro, then deploy from GitHub, a zip file or a template. Wait for the status to turn **Live** and check the remotegeeks.online address. [Your first Launchpad deployment](/resources/your-first-launchpad-deployment) compares the three routes.
3. **Connect the domain to the app.** In the app, open **Domains**, add `example.com` and `www.example.com`, and create the records shown. If the domain is registered with us and uses our DNS, **Set up DNS for me** adds them, and the HTTPS certificate follows automatically. See [use your own domain](/docs/use-your-own-domain).
4. **Set up email.** Order Premium Email or Google Workspace for the same domain. On RemoteGeeks DNS the mail records are added for you; elsewhere, **View DNS instructions** lists them. Do this last so your mail records go onto a domain whose DNS is already settled.

If your domain already receives email somewhere else, swap steps: plan the email move first so no messages are lost, then point the website.

## Billing basics

All RemoteGeeks products share one billing page and the saved card. Launchpad is a monthly or yearly subscription. Premium Email is priced per mailbox and Google Workspace per user, each monthly or yearly. Domains are paid per year with auto-renew on by default.

Two rules are worth knowing before you order. Google Workspace yearly plans are a one-year commitment: you can add users, but you cannot remove them until renewal. And when you cancel Premium Email, the plan runs until the end of the period you have paid for.

## Common mistakes

- **Leaving email confirmation for later.** You cannot deploy until your email address is confirmed. Click the link as soon as you sign up.
- **Buying Pro "just in case".** If you have one app and one database, Starter covers it and upgrading later is simple. Pay for Pro when you need the second app or more disk.
- **Pointing mail records before mailboxes exist.** Switching MX records before the new mailboxes are created means mail arrives at addresses that do not exist yet. Create mailboxes first, then switch.
- **Forgetting the www address.** Visitors type both. Add `www.example.com` as a second domain on the app.
- **Using custom nameservers without meaning to.** Records then live at your other DNS provider, and nothing can be added for you automatically. Choose RemoteGeeks DNS unless you already manage DNS elsewhere.

## Security notes

Use a strong, unique password for your RemoteGeeks account and keep it in a password manager: this account controls your domains, and a domain is the key to your website and email. Keep **transfer lock** on for every domain unless you are deliberately moving it away.

Give each colleague their own account membership instead of sharing a login, and give billing access only to the people who place orders. When you connect GitHub, grant access only to the repositories you intend to deploy. If you connect an AI tool, create a token with only the permissions it needs; everything it does is recorded in the app's **Activity** tab.

## Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| You cannot deploy anything | No Launchpad plan, or email not confirmed | Choose a plan under Launchpad and click the confirmation link in your inbox |
| No checkout button on Domains or Email | Your membership is not an owner or billing member | Ask the account owner to place the order or change your role |
| Domain still shows Transferring | Transfers take five to seven days | Approve the transfer email from your old registrar to speed it up |
| Custom domain check fails | DNS records not visible yet | Wait a little and press **Check now** again; DNS changes take time to spread |
| Email setup stuck before Ready to use | Mail records missing on a domain managed elsewhere | Add the MX and SPF records from **View DNS instructions**, then **Scan DNS again** |

## Frequently asked questions

### Do I need a domain to use Launchpad?

No. Every app gets its own address ending in remotegeeks.online with HTTPS. Many people deploy and test on that address first, then connect a domain once the app works.

### Can I use a domain I bought somewhere else?

Yes. You can connect it to an app by adding DNS records at your current provider, or transfer it to RemoteGeeks so everything is in one place. Email products also work with domains managed elsewhere.

### Is there a free trial?

No. Launchpad needs a paid plan before deploying. Starter is the low-cost way to try it with a real project.

### Can I change plans later?

Yes. You can switch Launchpad plans from the Launchpad page in your dashboard. Before moving to Starter, check that your apps and databases fit within its limits of one each.

### Where do I get help?

The [documentation](/docs) covers each portal flow step by step, every app has an AI assistant for deployment problems, and you can reach our team through the [contact page](/contact).

## Next steps

You now know what each product does, which Launchpad plan fits your project, and the order that avoids waiting on DNS. The next job is getting your first app online.

- [Your first Launchpad deployment](/resources/your-first-launchpad-deployment): compare GitHub, zip upload and templates.
- [Connect a custom domain](/resources/connect-a-custom-domain): point your domain at the app with free HTTPS.
- [Deploy your first app](/docs/deploy-your-first-app): the short version in the docs.
- [Google Workspace vs Premium Email](/resources/google-workspace-vs-premium-email): pick the right mailbox service.
- When you are ready, [choose a Launchpad plan](/launchpad#pricing) and deploy.
