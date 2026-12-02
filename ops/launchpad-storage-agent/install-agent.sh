#!/bin/bash
# Installs or updates the storage agent. Run as root on the app server, from this folder.
# Needs /etc/launchpad-storage-agent.env (see README.md); it is never overwritten.
set -euo pipefail
install -d /usr/local/lib/launchpad-storage-agent
install -m 0755 agent.py /usr/local/lib/launchpad-storage-agent/agent.py
install -m 0644 launchpad-storage-agent.service /etc/systemd/system/launchpad-storage-agent.service
[ -f /etc/launchpad-storage-agent.env ] || { echo "Create /etc/launchpad-storage-agent.env first (see README.md)"; exit 1; }
chmod 600 /etc/launchpad-storage-agent.env
systemctl daemon-reload
systemctl enable --now launchpad-storage-agent
systemctl restart launchpad-storage-agent
sleep 3
journalctl -u launchpad-storage-agent -n 15 --no-pager
