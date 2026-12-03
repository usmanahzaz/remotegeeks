---
name: deploy
description: Put the current project online with RemoteGeeks Launchpad and report its live address. Use when the user asks to deploy, publish, host or "put this online", or to ship a new version of an app that is already on Launchpad.
argument-hint: "[app name or ref]"
---

# Deploy with RemoteGeeks Launchpad

Use the `remotegeeks-launchpad` MCP tools. If they aren't available or return "not signed in", tell the user to run `/mcp`, choose **remotegeeks-launchpad** and sign in with their RemoteGeeks account (a Launchpad plan is needed to deploy).

1. Call `list_projects` to see the user's apps. If the user named an app (or `$ARGUMENTS` holds one), use that ref.
2. Decide how this project is deployed:
   - **The app already exists and deploys from GitHub**: make sure the user's changes are committed and pushed to the app's branch (ask before pushing), then call `deploy` with the app's ref.
   - **The app already exists and was deployed from files**: call `deploy_files` with `app` set to its ref.
   - **No app yet**: prefer GitHub if the project is a pushed repository the user wants auto-deploys for (they connect it once in the RemoteGeeks dashboard). Otherwise call `deploy_files` with a short `name`. Creating an app uses one of the apps in their plan: ask before creating one if they already have apps.
3. For `deploy_files`: send every file the app needs as text (images as base64), at most 200 files and 1 MB in total. Leave out `node_modules`, build output, `.git` and `.env` files. Static sites need an `index.html` at the top; Node apps a `package.json` with a `start` script; Python apps a `requirements.txt` and a `Procfile` (`web: …`).
4. Poll `get_deployment_status` every 10–20 seconds until it is `live` or `failed`.
5. When live, give the user the app's address. When failed, follow the `fix-deploy` skill.

Never print secrets. If the app needs keys (for example `.env` values), ask the user for them and store them with `set_env_var`, then redeploy.
