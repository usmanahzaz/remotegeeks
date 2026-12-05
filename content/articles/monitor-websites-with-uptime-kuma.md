---
title: Monitor your websites with Uptime Kuma, in one click on Launchpad
slug: monitor-websites-with-uptime-kuma
subtitle: Set up your own uptime monitor in a couple of minutes, get a message the moment a site goes down, and share a status page with your customers.
excerpt: Put Uptime Kuma online with one click, add checks for your sites and services, get alerts by email, Slack or Telegram, and publish a status page.
category: devops
tags: [uptime-kuma, monitoring, uptime, status-page, launchpad]
seoTitle: Self-Host Uptime Kuma in One Click: Uptime Monitoring
seoDescription: Set up Uptime Kuma on Launchpad with one click, monitor websites and APIs, get alerts on Slack, Telegram or email, and share a public status page.
publishedAt: 2026-12-05
updatedAt: 2026-12-05
related: [monitoring-and-uptime, deployments-logs-and-rollbacks, connect-a-custom-domain]
imageAlt: A cream desk bell on a terracotta base beside a round lamp glowing terracotta and a small potted plant
---

The worst way to learn your website is down is from a customer. The second worst is noticing hours later that sales stopped coming in.

Uptime Kuma checks your sites and services every minute or so and tells you the moment one stops answering, by email, Slack, Telegram, Discord or many other channels. It can also show a public status page, so customers can see that you know about a problem.

This guide is for site owners, agencies and small teams. You will put your own Uptime Kuma online with one click, add your first checks, set up alerts and publish a status page. You don't need to write code, and nothing here needs a terminal.

## What the Uptime Kuma template gives you

- **Your own Uptime Kuma, ready to use.** The template creates the owner account for you, so there is no setup screen for a stranger to find and claim.
- **One-click sign-in.** The app's page in your dashboard shows your username and password, and the **Open Uptime Kuma admin** button signs you straight in.
- **Settings and history are kept and backed up.** Your checks, alert settings and history live in the app's saved folder, which is copied every day with your other backups.
- **It runs on any plan.** Uptime Kuma is light: it needs 512 MB of memory per app.

## Step by step: set up Uptime Kuma

1. In your dashboard, open **Launchpad** and choose **Start from a template** (or **+ New → Start from a template**).
2. Click **Uptime Kuma**. That one click creates the app and starts its first deployment.
3. Wait for the status to turn **Live**. It usually takes one to three minutes.
4. On the app's **Overview** tab, click **Open Uptime Kuma admin**. You are signed in and see the dashboard.

You can also ask the Launchpad assistant: "help me monitor my website". It suggests the template as a card, and one click on **Apply** starts it.

## Add your first check

Uptime Kuma calls each check a **monitor**.

1. Click **Add New Monitor**.
2. Choose **HTTP(s)** as the type.
3. Give it a name, such as "Main website", and paste the address, such as `https://www.yourcompany.com`.
4. Leave the interval at 60 seconds to start with.
5. Click **Save**. The first result appears within a minute.

Add one monitor for each thing that matters: your website, your shop's checkout page, your API, your booking system.

### Other useful checks

- **HTTP(s) - Keyword** checks that a page contains a word, not just that it answers. Use a word that only appears when the page works, such as "Add to cart". This catches pages that load but show an error.
- **TCP Port** checks that a service such as a mail server is accepting connections.
- **DNS** checks that your domain still points where it should.
- **Certificate expiry**: on HTTP(s) monitors, turn on the certificate expiry notification to get a warning days before an HTTPS certificate runs out.

## Get alerts where you'll see them

A check is only useful if the alert reaches you.

1. Open **Settings → Notifications** and click **Setup Notification**.
2. Pick a channel. Telegram, Slack, Discord, Microsoft Teams and email (SMTP) are the most common.
3. Follow the short instructions for that channel, click **Test** to make sure a message arrives, then **Save**.
4. Tick **Default enabled** and **Apply on all existing monitors** so every check uses it.

For email alerts you need a mailbox that can send through SMTP. A Premium Email mailbox on your domain works well. Use its SMTP details in the notification settings.

## Share a status page

A status page tells customers what's working without them having to ask.

1. Click **Status Pages → New Status Page** and give it a name and short address.
2. Add the monitors you want customers to see. Leave internal ones off.
3. Click **Save**. Share the link, or put it in your website's footer.

To show it on your own domain, such as `status.yourcompany.com`, add the domain on the app's **Domains** tab in Launchpad (see [Connect a custom domain](/resources/connect-a-custom-domain)), then add the same domain under **Domain Names** in the status page's settings in Uptime Kuma.

## One honest limit

A monitor can only report what it can reach. If the network or server that runs your monitor has a problem, the monitor goes quiet too. For sites where every minute counts, pair Uptime Kuma with a simple external check from a second provider, so one failure can't hide another. [Monitoring and uptime](/resources/monitoring-and-uptime) explains how to set that up.

## Common mistakes

- **Checking only the home page.** Home pages are often cached and keep working when the shop or login behind them is broken. Monitor the pages that earn money.
- **Alerts nobody reads.** An email folder full of alerts gets ignored. Send urgent alerts to a phone app such as Telegram, and keep email for the rest.
- **Intervals that are too short.** Checking every 20 seconds rarely helps a small team act faster, and it can trip rate limits on the services you check. One minute is a good start.
- **No retries.** Set **Retries** to 1 or 2 so a single slow response doesn't wake you at night.

## Troubleshooting

**A monitor says down, but the site opens for me.** Open the monitor to see the error. A timeout often means the site is slow rather than down; raise the timeout. A certificate error means the HTTPS certificate is wrong for that address.

**Alerts don't arrive.** Go to **Settings → Notifications**, open the channel and click **Test**. If the test fails, the details for that channel are wrong.

**The sign-in button shows "This sign-in link has expired".** Each link works once and only for a couple of minutes. Go back to your dashboard and click **Open Uptime Kuma admin** again.

## Frequently asked questions

### I changed my password in Uptime Kuma. Does the dashboard still work?

The **Open Uptime Kuma admin** button keeps working. The password shown in your dashboard is the original one, so it stops working once you change it in Uptime Kuma.

### Should I turn on two-step sign-in?

Yes, especially if you share your status page widely. Turn it on under **Settings → Security**. After that, the dashboard button opens the sign-in page instead of signing you straight in, because the second step needs your phone.

### Can it check sites that aren't on Launchpad?

Yes. It checks any address it can reach on the internet: sites on other hosts, your shop platform, APIs you depend on.

### What happens to my monitors if I redeploy?

They stay. Monitors, settings and history are in the app's saved folder, which a redeploy doesn't touch. Only deleting the app removes them, and the confirmation screen says so first.

## Next steps

- Read [Monitoring and uptime](/resources/monitoring-and-uptime) for the bigger picture: health endpoints, error tracking and sensible alerts.
- Automate what happens after an alert with [n8n](/resources/automate-work-with-n8n).
- The full reference for templates is in [Start from a template](/docs/start-from-a-template).
