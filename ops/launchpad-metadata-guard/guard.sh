#!/bin/bash
# Stops containers (customer apps, builds, databases) from reaching the Compute Engine metadata service.
# The metadata service hands out identity tokens for the server and its service account; the Launchpad agents use
# those tokens to prove they run on our app server, so no customer container may ever obtain one.
# The agents themselves run on the host (not in a container) and keep access. Safe to run again: it never adds twice.
set -euo pipefail
METADATA=169.254.169.254
command -v iptables >/dev/null || { echo "iptables not found"; exit 1; }
# Docker creates DOCKER-USER; make sure it exists even if Docker hasn't started it yet
iptables -N DOCKER-USER 2>/dev/null || true
iptables -C FORWARD -j DOCKER-USER 2>/dev/null || iptables -I FORWARD 1 -j DOCKER-USER
# Traffic forwarded from any container network to the metadata address is dropped (TCP and UDP)
iptables -C DOCKER-USER -d "$METADATA/32" -j DROP 2>/dev/null || iptables -I DOCKER-USER 1 -d "$METADATA/32" -j DROP
echo "metadata guard: containers can no longer reach $METADATA"
