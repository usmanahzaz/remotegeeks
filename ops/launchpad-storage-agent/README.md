# Launchpad storage agent

Hard disk limits per customer account on the app servers (Starter 5 GB, Pro 50 GB; set per plan in the admin:
Plans → Launchpad → *Disk space*).

| What a customer writes | Where | Limit |
| --- | --- | --- |
| Files their app keeps (`/data`) | Docker volume `<app uuid>-data` | the account's disk space (all apps + databases together) |
| Database data | the database's Docker volume | the same account limit |
| Anything else inside the container | the container's writable layer | 1 GB per container, reset on every deploy |
| Logs | Docker json-file logs | 3 × 10 MB per container |

How: Docker's data lives on a separate XFS disk mounted at `/lpdata` with project quotas. The agent gives every
account its own XFS project (live: 1,000,000 + organisation ID; staging: 2,000,000 + organisation ID) with a hard
limit from the plan, and puts each customer volume into it the moment Docker creates the volume. Volumes that no
account claims go into a 100 MB quarantine project. Usage is reported to Launchpad every minute (portal: Launchpad →
*Disk space*).

## Install on a new app server (as root)

1. Attach a balanced persistent disk with device name `lp-data` (Compute Engine).
2. `bash setup-disk.sh` (formats it as XFS, moves Docker onto it, sets the 1 GB and log caps). Docker starts empty on
   the new disk: restart the proxy in Coolify and redeploy every app afterwards (do this before customers are on the server,
   or move their volumes first).
3. Create `/etc/launchpad-storage-agent.env` (no secrets: the agent proves which server it is with a Google-signed
   identity token; Launchpad accepts servers listed in `LAUNCHPAD_AGENT_INSTANCES`, default `lp-app-1`, in project
   `LAUNCHPAD_AGENT_GCP_PROJECT`, default `remotegeeks-launchpad`):

   ```
   LP_TARGETS=live=https://portal.remotegeeks.com staging=https://remotegeeks-staging.up.railway.app
   ```
4. `bash install-agent.sh`, then check: `journalctl -u launchpad-storage-agent -f` and `xfs_quota -x -c 'report -p -h' /lpdata`.

Tests: `python3 -m unittest test_agent.py`.
