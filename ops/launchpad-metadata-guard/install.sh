#!/bin/bash
# Installs the metadata guard on an app server and applies it now and on every boot. Run as root from this folder.
# Check afterwards from inside any container: curl -s -m 3 -H 'Metadata-Flavor: Google' http://169.254.169.254/ must time out.
set -euo pipefail
install -d /usr/local/lib/launchpad-metadata-guard
install -m 0755 guard.sh /usr/local/lib/launchpad-metadata-guard/guard.sh
install -m 0644 launchpad-metadata-guard.service /etc/systemd/system/launchpad-metadata-guard.service
systemctl daemon-reload
systemctl enable --now launchpad-metadata-guard
systemctl restart launchpad-metadata-guard
iptables -S DOCKER-USER | grep 169.254.169.254
