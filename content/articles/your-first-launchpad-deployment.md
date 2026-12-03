---
title: Your first Launchpad deployment: GitHub, zip upload or template
slug: your-first-launchpad-deployment
subtitle: Pick the right route for your project, deploy a tiny working app, and understand what Live really means.
excerpt: Compare the three ways to deploy on Launchpad, then put a minimal Express app or static site online with HTTPS on a remotegeeks.online address.
category: getting-started
tags: [launchpad, deployment, nodejs, express, static-sites]
seoTitle: Your First Launchpad Deployment: GitHub, Zip or Template
seoDescription: Deploy your first app on Launchpad from GitHub, a zip upload or a template. Includes a minimal Express app and static site that go live with HTTPS first time.
publishedAt: 2026-12-04
updatedAt: 2026-12-04
related: [deploy-from-github-auto-deploy, getting-started-with-remotegeeks, deployments-logs-and-rollbacks]
imageAlt: A cream retro computer and a paper plane on a terracotta block
featured: true
---

This guide is for anyone putting their first app on Launchpad, whether you have a repository on GitHub, a folder of files on your laptop, or nothing yet. It compares the three ways to deploy, gives you two tiny projects that are known to work, and explains what happens between clicking deploy and seeing your app online.

By the end you will have a live app on a remotegeeks.online address with HTTPS, and you will know which route to use for your real project.

You need a Launchpad plan and a confirmed email address before you can deploy. If you have not chosen a plan yet, [Getting started with RemoteGeeks](/resources/getting-started-with-remotegeeks) explains the difference between Starter and Pro.

## The three ways to deploy

Launchpad gives you three routes from the board: **Deploy from GitHub**, **Upload files** and **Start from a template**. They all end in the same place, an app with its own address, but they suit different situations.

| | Deploy from GitHub | Upload files | Start from a template |
|---|---|---|---|
| Best for | Projects already in a repository | Quick one-off sites, no Git | WordPress or a starter project |
| How updates work | Every push to the branch redeploys | Upload a new zip | Download, edit, upload a new version |
| What it supports | Node, PHP and Laravel, Python, static sites, any Dockerfile | Static sites, Node apps, Python apps (zip up to 50 MB) | WordPress, Landing page, Next.js site, Python API |
| Secrets | Add under Variables; names pre-filled from .env.example | Add under Variables (.env files are skipped) | Set up by the template |

### When to choose each route

Choose **GitHub** for anything you will keep working on. Automatic deploys on every push, a history of commits next to each deployment and support for Dockerfiles make it the route most projects end up on. [Deploy from GitHub with automatic deploys](/resources/deploy-from-github-auto-deploy) covers it in depth.

Choose **Upload files** when you have a finished static site or a small app and do not want to set up a repository. It works for static sites with an `index.html` at the top of the zip, Node apps with a `package.json` that has a `start` script, and Python apps with a `requirements.txt` plus a `Procfile`. PHP projects and Dockerfile-only projects need GitHub.

Choose **Start from a template** for WordPress, which comes with its own database and a guided setup, or to get a working Landing page, Next.js site or Python API you can modify.

There is also a fourth route if you work with an AI coding tool: connect it to Launchpad and ask it to deploy for you. See [Use Claude with Launchpad](/docs/use-claude-with-launchpad).

## A minimal Node app that deploys first time

Most first-deploy problems come from two things: the app listening on the wrong port, or listening only on `localhost`. Launchpad sets a `PORT` variable for your app, and the app must listen on that port on all interfaces (`0.0.0.0`) so traffic from outside the container can reach it.

Here is a complete Express app. Create a folder called `hello-launchpad` with two files.

```json
{
  "name": "hello-launchpad",
  "version": "1.0.0",
  "private": true,
  "main": "server.js",
  "scripts": {
    "start": "node server.js"
  },
  "engines": {
    "node": "20.x"
  },
  "dependencies": {
    "express": "^4.21.2"
  }
}
```

```js
const express = require('express');

const app = express();
const port = process.env.PORT || 3000;

app.get('/', (req, res) => {
  res.send('Hello from Launchpad');
});

app.get('/health', (req, res) => {
  res.status(200).json({ status: 'ok' });
});

app.listen(port, '0.0.0.0', () => {
  console.log(`Listening on port ${port}`);
});
```

The first file is `package.json`, the second `server.js`. A few details matter:

- The `start` script tells Launchpad how to run the app. Without it, a zip upload cannot start.
- `engines.node` sets the Node version. Without it, Launchpad uses Node 20.
- `process.env.PORT || 3000` reads the port Launchpad provides and falls back to 3000 on your machine.
- The `/health` route is optional, but gives you a cheap endpoint to use as the health check path later.

Run it locally first to make sure it works, and to create the lockfile:

```bash
npm install
npm start
```

Open `http://localhost:3000` and you should see the greeting. Commit `package-lock.json` alongside your code: Launchpad uses the lockfile to install exactly the versions you tested.

## A minimal static site

A static site needs nothing more than an `index.html` at the top level. There is no build step and no port to think about.

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Hello from Launchpad</title>
  </head>
  <body>
    <h1>Hello from Launchpad</h1>
    <p>This page is served over HTTPS.</p>
  </body>
</html>
```

Add stylesheets, images and other pages next to it as normal, with relative links between them.

## Step by step: deploy from GitHub

1. Push your project to a GitHub repository.
2. In the dashboard, open **Launchpad** and choose **Deploy from GitHub**.
3. Click **Connect GitHub** and choose which repositories RemoteGeeks may read: all, or only the ones you pick.
4. Back on the board, click **Deploy** next to your repository. Launchpad reads the code, detects the framework, commands and port, and starts the first deployment.
5. Watch the build on the app's page. When the status turns **Live**, open the address at the top.

To check the detected settings and fill in variables before the first build, use **Step-by-step setup** at the bottom of the repository list instead of **Deploy**.

## Step by step: deploy a zip upload

1. Zip the contents of the folder, not the folder itself, so `package.json` or `index.html` sits at the top level. Leave out `node_modules` and `.env`.
2. In **Launchpad**, choose **Upload files**.
3. Choose the zip, give the app a name and click **Upload and deploy**.
4. Wait for **Live**, then open the address.

On macOS or Linux, run this from inside the project folder:

```bash
zip -r ../hello-launchpad.zip . -x "node_modules/*" ".env" ".git/*"
```

To publish changes later, open the app and use **Upload new version** on the Overview tab. Variables, address and domains stay as they are. The [upload files guide](/docs/upload-files) has the details.

## Step by step: start from a template

1. In **Launchpad**, choose **Start from a template**.
2. Click the template you want. That one click creates the app and starts its first deployment.
3. For WordPress, wait for **Live**, click **WordPress admin**, then choose a language, name the site and create your login.

A template uses one of your plan's apps. The [templates guide](/docs/start-from-a-template) covers WordPress setup and how to edit the starter projects.

## What Live means

A deployment goes through three stages: build, health check and live. Launchpad builds your app in an isolated container, starts it, and then calls it on the configured port and health check path (by default `/`). The path must answer with a 2xx status. Only when that check succeeds does the new version start receiving traffic, and the status turns **Live**.

![Deploy pipeline: push, build, health check, live, with a failed build keeping the previous version](/images/articles/diagrams/deploy-pipeline.svg "A new version only goes live after it passes the health check")

If the build or health check fails, the previous live version keeps running. On a first deployment there is nothing previous to keep, so the app simply is not live until a deployment succeeds.

Your app's address ends in `remotegeeks.online` and has HTTPS from the start. It keeps working even after you add your own domain.

## Common mistakes

- **Listening on localhost.** `app.listen(port, 'localhost')` is unreachable from outside the container. Listen on `0.0.0.0`.
- **Hard-coding a port.** If your code listens on 8080 but Launchpad checks a different port, the health check fails. Read `process.env.PORT`.
- **Zipping the folder instead of its contents.** Launchpad then finds a single folder at the top and cannot recognise the project. Zip from inside the folder.
- **Including node_modules in the zip.** It bloats the upload towards the 50 MB limit and is reinstalled anyway. Exclude it.
- **Putting secrets in .env and uploading it.** .env files are skipped on purpose. Add those values under **Variables**.

## Security notes

Keep secrets out of your repository and your zip. API keys and passwords belong in the app's **Variables** tab, where they are stored encrypted, hidden in the dashboard and never written to logs. Commit a `.env.example` with variable names and empty values instead, and Launchpad pre-fills the names when you deploy from GitHub.

When connecting GitHub, choose only the repositories you want to deploy rather than granting access to all of them. You can change this on GitHub at any time.

## Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| Health check fails after a successful build | App listens on another port or on localhost | Listen on `0.0.0.0` and read `PORT` |
| Upload says it could not recognise the project | Files are inside a subfolder of the zip | Re-zip from inside the project folder |
| Upload says it cannot tell how to start the app | No `start` script, or no `Procfile` for Python | Add `"start"` to package.json, or a Procfile line such as `web: python app.py` |
| Upload rejects a Dockerfile project | Zip uploads cannot build Dockerfile-only projects | Deploy the project from GitHub |
| Build fails with a missing package | Dependency not in package.json | Install it, commit package.json and the lockfile, deploy again |

When a deployment fails, open it under **Deployments**: the reason is summarised in plain words at the top of the build log, and the app's AI assistant can explain it further.

## Frequently asked questions

### How long does a first deployment take?

Simple apps are often live in about a minute. Larger projects take longer because dependencies have to be installed and the app built. You can follow every step in the streaming build log.

### Can I switch from zip uploads to GitHub later?

Yes, by deploying the repository as a new app and moving your domain across. Variables do not carry over between apps, so copy them into the new app's **Variables** tab. On Starter, which allows one app, delete the old app first or move to Pro for the changeover.

### Do I need a Dockerfile?

No. Launchpad detects common frameworks without one. If your repository has a Dockerfile, Launchpad uses it, which is useful for projects it does not recognise.

### Why does my app need a health check?

It stops a broken version from replacing a working one. If the new version does not answer, visitors keep seeing the previous version while you fix the problem.

## Next steps

You have a live app and know which route suits your project. From here, make updates routine and connect your own domain.

- [Deploy from GitHub with automatic deploys](/resources/deploy-from-github-auto-deploy): branches, detection and auto-deploy.
- [Environment variables and secrets](/resources/environment-variables-and-secrets): configure your app safely.
- [Deployments, logs and rollbacks](/resources/deployments-logs-and-rollbacks): what to do when a deploy fails.
- [Use your own domain](/docs/use-your-own-domain): point example.com at your app.
- Not on a plan yet? [Compare Launchpad plans](/launchpad#pricing) and deploy your first app.
