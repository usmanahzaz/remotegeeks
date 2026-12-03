# RemoteGeeks Launchpad for Claude

Deploy and manage web apps on [RemoteGeeks Launchpad](https://remotegeeks.com/launchpad) by asking Claude:
"deploy this folder", "why did my last deploy fail?", "add my Stripe key", "connect shop.example.com", "roll back to yesterday".

## Claude (claude.ai and Claude Desktop)

Settings → Connectors → **Add custom connector**, then:

- Name: `RemoteGeeks Launchpad`
- URL: `https://portal.remotegeeks.com/api/launchpad/mcp`

Click **Connect** and sign in with your RemoteGeeks account. You choose what Claude may do (read, deploy, change settings, manage domains) and can disconnect it any time from your RemoteGeeks dashboard.

## Claude Code

```bash
claude plugin marketplace add Remote-Geeks/remotegeeks-claude-plugin
claude plugin install remotegeeks-launchpad@remotegeeks
```

Then run `/mcp` in Claude Code, choose **remotegeeks-launchpad** and sign in. The plugin adds two skills:

- `/remotegeeks-launchpad:deploy`: put the current project online and get its address
- `/remotegeeks-launchpad:fix-deploy`: find out why a deployment failed and fix it

You can also connect without the plugin: `claude mcp add --transport http remotegeeks-launchpad https://portal.remotegeeks.com/api/launchpad/mcp`.

## What it can do

| Tool | What it does |
| --- | --- |
| `list_projects`, `get_app` | Your projects and apps, with status and live address |
| `deploy` | Deploy the latest commit of an app's GitHub branch |
| `deploy_files` | Deploy a project straight from its files (no GitHub needed) |
| `get_deployment_status`, `list_deployments`, `get_logs` | Follow builds and read build or runtime logs |
| `list_env_vars`, `set_env_var` | Variable names (values are never shown) and setting values, stored encrypted |
| `add_domain`, `list_domains` | Connect your own domain with HTTPS |
| `restart_app` | Restart an app |
| `rollback`, `stop_app` | Roll back or stop an app (Claude asks you first) |

A RemoteGeeks account with a Launchpad plan is needed to deploy. Everything Claude does shows up in the app's **Activity** tab.

Help: [remotegeeks.com/docs/use-claude-with-launchpad](https://remotegeeks.com/docs/use-claude-with-launchpad) · support@remotegeeks.com · [Privacy policy](https://remotegeeks.com/legal/privacy)
