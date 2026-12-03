---
name: fix-deploy
description: Find out why a RemoteGeeks Launchpad deployment failed or an app is down, explain it in plain words and fix it. Use when a deploy failed, the site shows an error, or the user asks why their Launchpad app isn't working.
argument-hint: "[app ref]"
---

# Fix a failed Launchpad deployment

Use the `remotegeeks-launchpad` MCP tools.

1. Find the app (`list_projects`, or the ref in `$ARGUMENTS`) and its latest deployment (`list_deployments`).
2. If the latest deployment failed, read its build log: `get_logs` with `deployment_id`. If it is live but the site misbehaves, read the running app's log: `get_logs` with `app`.
3. Explain the cause in one or two plain sentences before changing anything. Common causes: a missing environment variable (check `list_env_vars`; names only, values are never shown), the app not listening on the `PORT` it is given, a build command that fails locally too, or a missing start command.
4. Fix it in the user's code or settings, with their agreement:
   - Code fix: change the files, then deploy again (`deploy` after pushing, or `deploy_files` for apps deployed from files).
   - Missing variable: ask the user for the value, `set_env_var`, then deploy again.
5. If the previous version was fine and the user wants the site back now, offer `rollback`. It replaces what is live, so only call it with `confirm: true` after the user agrees.

Poll `get_deployment_status` until the new deployment is `live` or `failed`, and tell the user the result.
