#!/bin/bash
# One-time: move Docker onto the XFS quota disk. Run as root on the app server.
#   - formats the attached disk (Google device name "lp-data") as XFS, mounts it at /lpdata with project quotas
#   - points Docker at it (classic overlay2 storage; containers must be recreated afterwards, see below)
#   - caps every container's writable layer at 1 GB and every container's logs at 3 x 10 MB
#   - limits unwritten file data (32 MB background / 128 MB per writer) so big writes can't exhaust an app's memory
# Safe to re-run: steps already done are skipped.
set -euo pipefail
DEV=/dev/disk/by-id/google-lp-data
MNT=/lpdata
[ -b "$DEV" ] || { echo "disk $DEV not attached"; exit 1; }

if ! blkid "$DEV" | grep -q 'TYPE="xfs"'; then
  mkfs.xfs -f -L lpdata "$DEV"
fi
mkdir -p "$MNT"
UUID=$(blkid -s UUID -o value "$DEV")
grep -q "$UUID" /etc/fstab || echo "UUID=$UUID $MNT xfs defaults,prjquota,nofail 0 2" >> /etc/fstab
mountpoint -q "$MNT" || mount "$MNT"
grep " $MNT " /proc/mounts | grep -q prjquota || { echo "$MNT is not mounted with prjquota"; exit 1; }

python3 - <<'PY'
import json, os
p = '/etc/docker/daemon.json'
d = json.load(open(p)) if os.path.exists(p) and os.path.getsize(p) else {}
want = {'data-root': '/lpdata/docker', 'storage-driver': 'overlay2', 'storage-opts': ['overlay2.size=1G'],
        'log-driver': 'json-file', 'log-opts': {**d.get('log-opts', {}), 'max-size': '10m', 'max-file': '3'}}
if all(d.get(k) == v for k, v in want.items()):
    print('daemon.json already set'); raise SystemExit(0)
open(p + '.before-lpdata', 'w').write(json.dumps(d, indent=2))
d.update(want)
json.dump(d, open(p, 'w'), indent=2)
print('daemon.json updated (backup: daemon.json.before-lpdata)')
PY

# Docker 29 keeps images and containers in containerd's store by default; per-container size limits need the classic
# overlay2 storage on the XFS disk, so Docker starts empty there. Afterwards recreate what ran before:
# Coolify → the server → Proxy → Restart, and redeploy each app (Launchpad: Redeploy). Volumes are kept on the old disk
# under /var/lib/docker/volumes only if they existed there; customer data should be moved before switching a busy server.
if [ "$(docker info --format '{{.DockerRootDir}}' 2>/dev/null)" != "$MNT/docker" ]; then
  systemctl restart docker
fi

# Write data out early and slow down heavy writers, instead of letting unwritten data pile up in an app's memory
# (with a small memory limit, a fast large write could otherwise get the app killed).
cat > /etc/sysctl.d/90-launchpad-writeback.conf <<'SYSCTL'
vm.dirty_background_bytes = 33554432
vm.dirty_bytes = 134217728
SYSCTL
sysctl -q --system

docker info --format 'Docker root: {{.DockerRootDir}}  driver: {{.Driver}}'
echo "Check the 1 GB cap (should fail with 'No space left on device'):"
docker run --rm alpine sh -c 'dd if=/dev/zero of=/big bs=1M count=1100 2>&1 | tail -1' || true
