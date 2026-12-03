# Launchpad backup agent

Backs up every Launchpad app's **saved folder** (Docker volume `<app uuid>-data`) and a **dump of each PostgreSQL or
MySQL database connected to it**, on the schedule of the account's plan (Admin → Plans → Launchpad → *Backups kept* and
*Back up every*), and carries out restores asked for in the portal (app → **Backups** → **Restore**).

| | |
| --- | --- |
| Where backups go | One [restic](https://restic.net) repository per account, in a Cloud Storage bucket (off the app server) |
| Encryption | Each account has its own key, made by Launchpad and kept there encrypted; the bucket only holds encrypted data |
| Kept | The plan's number of days (always at least the newest backup). Backups of a deleted app are removed after the same number of days |
| Not included | App code (rebuilt on every deploy) and Redis (caches and queues) |
| Restore | Backs up the app as it is first (listed as *Before a restore*, so it can be undone), stops the app, replaces its folder and databases, starts it again |
| Plan without backups, or suspended | Nothing new is made and nothing is removed |

The agent only makes outgoing calls and proves which server it is with the server's Google identity token, like the
storage agent. It reaches the bucket with the server's own service account (no key file on the server).

## Install on an app server (as root)

1. The bucket exists, and the server's service account may read and write it (*Storage Object Admin* on that bucket
   only), and the VM's access scopes allow Cloud Storage read/write.
2. Create `/etc/launchpad-backup-agent.env`:

   ```
   LP_TARGETS=live=https://portal.remotegeeks.com staging=https://remotegeeks-staging.up.railway.app
   LP_REPOSITORY=gs:remotegeeks-launchpad-backups:/{env}/{org}
   ```
3. `bash install-agent.sh` (installs restic if missing), then check: `journalctl -u launchpad-backup-agent -f`.

Losing an account's key in Launchpad (or the encryption secret Launchpad keeps it with) makes that account's backups
unreadable: never change `PAYLOAD_SECRET` / the encryption key without moving the keys first.

Tests: `python3 -m unittest test_agent.py`.
