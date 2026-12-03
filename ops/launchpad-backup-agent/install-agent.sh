#!/bin/bash
# Installs or updates the backup agent. Run as root on the app server, from this folder.
# Needs /etc/launchpad-backup-agent.env (see README.md); it is never overwritten.
set -euo pipefail
command -v restic >/dev/null || { apt-get update -q && apt-get install -y -q restic; }
install -d /usr/local/lib/launchpad-backup-agent
install -m 0755 agent.py /usr/local/lib/launchpad-backup-agent/agent.py
install -m 0644 launchpad-backup-agent.service /etc/systemd/system/launchpad-backup-agent.service
[ -f /etc/launchpad-backup-agent.env ] || { echo "Create /etc/launchpad-backup-agent.env first (see README.md)"; exit 1; }
chmod 600 /etc/launchpad-backup-agent.env
systemctl daemon-reload
systemctl enable --now launchpad-backup-agent
systemctl restart launchpad-backup-agent
sleep 3
journalctl -u launchpad-backup-agent -n 15 --no-pager
