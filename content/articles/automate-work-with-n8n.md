---
title: Automate your work with n8n and AI, in one click on Launchpad
slug: automate-work-with-n8n
subtitle: Set up your own n8n in a couple of minutes, build your first workflow, and add an AI step that reads, sorts and replies for you.
excerpt: Put n8n online with one click, then connect your apps, run tasks on a schedule or from a webhook, and add AI steps, with no server to look after.
category: technology-trends
tags: [n8n, automation, ai-agents, workflows, launchpad]
seoTitle: Self-Host n8n in One Click: Workflows and AI Automation
seoDescription: Set up your own n8n on Launchpad with one click, sign in from your dashboard, build a first workflow, add AI steps and keep everything backed up daily.
publishedAt: 2026-12-05
updatedAt: 2026-12-05
related: [hosting-ai-applications, future-of-cloud-deployment-ai-agents, environment-variables-and-secrets]
imageAlt: Three cream blocks linked by terracotta arches, a sand-coloured ball on top, beside a small potted plant
---

Most small businesses run on copy and paste. A form comes in, someone types it into a spreadsheet, someone else emails the customer, and a week later a reminder goes out by hand. Each step is small, and together they eat hours.

n8n takes those steps off your plate. You build a workflow by joining blocks together: "when a form is sent, add a row to the sheet, post in our team chat, and email the customer". It runs on its own from then on. With an AI step in the middle, it can also read a message, decide what kind it is and draft a reply.

This guide is for business owners, freelancers and small teams. You will put your own n8n online with one click, sign in, build a first workflow and add AI to it. You don't need to write code, and nothing here needs a terminal.

## What the n8n template gives you

- **Your own n8n, ready to use.** The template sets n8n up with an owner account made from your email, so there is no setup screen for a stranger to find and claim.
- **One-click sign-in.** The app's page in your dashboard shows your sign-in email and password, and the **Open n8n admin** button signs you straight in.
- **Everything is kept and backed up.** Workflows, saved credentials and run history live in the app's saved folder, which is copied every day with your other backups.
- **A web address for webhooks.** Every app gets its own HTTPS address, so services like Stripe, Typeform or GitHub can send events to your workflows.

n8n needs a plan with at least 1 GB of memory per app. If your plan is smaller, the template card says so.

## Step by step: set up n8n

1. In your dashboard, open **Launchpad** and choose **Start from a template** (or **+ New → Start from a template**).
2. Click **n8n**. That one click creates the app and starts its first deployment.
3. Wait for the status to turn **Live**. It usually takes two to four minutes.
4. On the app's **Overview** tab, click **Open n8n admin**. You are signed in as the owner.

On the very first start, n8n prepares its database and shows "n8n is starting up. Please wait" for about a minute. It opens by itself when it's ready.

You can also ask the Launchpad assistant: "set up n8n for me". It suggests the template as a card, and one click on **Apply** starts it.

## Build your first workflow

A workflow starts with a **trigger** (what starts it) and continues with **steps** (what it does). A simple, useful first one:

1. In n8n, click **Create workflow**.
2. Add a trigger. **Schedule Trigger** runs at times you choose, for example every weekday at 9:00. **Webhook** runs whenever another service sends data to the address n8n gives you.
3. Add a step. Search for the app you want, such as Google Sheets, Slack, Gmail or an HTTP Request for any service with an API.
4. Connect your account when n8n asks. It saves the sign-in as a credential, stored encrypted in your app.
5. Click **Execute workflow** to try it and check the output of each step, then click **Publish**. From then on it runs on its own.

Start with one small job you do every week. Once it works, the next one is quicker.

### Ideas that save time straight away

- New website form → add to a spreadsheet → notify your team chat → send a thank-you email.
- Every Monday → collect last week's orders → email a summary.
- New paid invoice → create the customer in your CRM → add them to your newsletter list.
- A site you look after goes down → message you (pair this with [Uptime Kuma](/resources/monitor-websites-with-uptime-kuma)).

## Add AI to a workflow

n8n has AI steps built in. The **AI Agent** step sends text to an AI model with your instructions and passes its answer to the next step. It works with Claude, OpenAI models and others. You add your own API key from the provider as a credential.

A good first AI workflow is sorting incoming email:

1. Trigger on new email in a shared inbox.
2. Add an **AI Agent** step with instructions like: "Read this email. Reply with one word: sales, support, invoice or other."
3. Add a **Switch** step that sends each kind down its own path: sales to your CRM, support to your helpdesk, invoices to accounts.
4. On the support path, add a second AI step that drafts a reply and saves it as a draft for a person to check and send.

Keep a person in the loop for anything that goes to customers, at least until you trust the results. Ask the model for short, fixed answers ("one word", "yes or no") when the next step makes a decision on them.

AI calls are charged by the provider whose key you use, not by Launchpad. Look at the provider's usage page after your first few days.

## Use your own domain

Your n8n works on its Launchpad address straight away. To use your own, such as `automations.yourcompany.com`:

1. Add the domain on the app's **Domains** tab and create the DNS record it shows. See [Connect a custom domain](/resources/connect-a-custom-domain).
2. When the domain shows as active, open the **Variables** tab and change **WEBHOOK_URL** to your domain, for example `https://automations.yourcompany.com/`.
3. Redeploy. Webhook addresses in n8n now use your domain. Update any service that still sends to the old address.

## Change your password

n8n keeps the owner account in step with your app's settings. To change the password, open the **Variables** tab, change **N8N_OWNER_PASSWORD** and redeploy. The new password works as soon as the app is live again, and the dashboard shows it.

## Common mistakes

- **Leaving test webhooks in place.** n8n has a test address (used while you build) and a production address (used once the workflow is published). Give other services the production address.
- **Forgetting to publish.** A workflow only runs on its own after you click **Publish**.
- **Polling too often.** A schedule every minute that checks a service with nothing new still uses memory and the other service's limits. Use a webhook where the service offers one.
- **Putting API keys in steps.** Save keys as credentials, not typed into a step, so they are encrypted and not shown in run history.

## Troubleshooting

**"n8n is starting up" stays for more than a few minutes.** Open the app's **Logs** tab. If you see out-of-memory messages, your plan's memory is too small for your workflows.

**A webhook isn't firing.** Check the workflow is published, that the service uses the production address, and that **WEBHOOK_URL** matches the address you actually use.

**The sign-in button shows "This sign-in link has expired".** Each link works once and only for a couple of minutes. Go back to your dashboard and click **Open n8n admin** again.

## Frequently asked questions

### Can I invite my team?

Yes. In n8n, open **Settings → Users** and click **Invite**. If n8n can't send email yet, use **Copy Invite Link** and send the link yourself. Each person signs in with their own email and password.

### Is n8n free to use?

n8n's licence lets you run it for your own business's workflows. Offering n8n itself as a service to other companies needs a licence from n8n. Your Launchpad plan covers the hosting.

### What happens to my workflows if I redeploy?

They stay. Workflows, credentials and history are in the app's saved folder, which a redeploy doesn't touch. Only deleting the app removes them, and the confirmation screen says so first.

### Can the Launchpad assistant help?

Yes. Ask it to set up n8n, check why the app is unhealthy, or explain a log message. Changes it suggests appear as cards, and nothing happens until you click **Apply**.

## Next steps

- Read [Hosting AI applications](/resources/hosting-ai-applications) to run your own AI app next to n8n.
- Keep an eye on everything with [Uptime Kuma](/resources/monitor-websites-with-uptime-kuma).
- The full reference for templates is in [Start from a template](/docs/start-from-a-template).
