#!/usr/bin/env python3
"""
RemoteGeeks Launchpad storage agent (runs as root on each app server).

Enforces each account's disk limit with XFS project quotas on the Docker data disk:
  - every customer volume (app /data volumes and database volumes) is put into its account's project
    the moment Docker creates it (docker events), before the app can write to it;
  - each project has a hard limit = the account's plan (Starter 5 GB, Pro 50 GB, ...);
  - usage per account is reported back to Launchpad every minute.

It only makes outgoing HTTPS calls (no open ports) and proves which server it is with a Google-signed identity
token from the Compute Engine metadata server (no stored secret). Settings in /etc/launchpad-storage-agent.env:
  LP_TARGETS   space-separated "name=url" pairs, e.g. "live=https://portal.remotegeeks.com staging=https://..."
  LP_SECRET_<NAME>  optional: a shared secret instead (only for servers outside Google Cloud)
  LP_MOUNT     XFS mount with prjquota (default /lpdata)
If Launchpad can't be reached, nothing is loosened: existing limits stay as they are.
"""
import json, os, re, subprocess, sys, threading, time, urllib.parse, urllib.request

MOUNT = os.environ.get('LP_MOUNT', '/lpdata')
API = '/api/launchpad/agent/storage'
QUARANTINE_ID, QUARANTINE_LIMIT = 9_000_000, '100m'   # volumes no account claims (yet)
ENV_BASE = {'production': 1_000_000, 'staging': 2_000_000}
REFRESH_S, REPORT_S = 15, 60
UUID = re.compile(r'[a-z0-9]{24}')

lock = threading.Lock()
targets = {}        # name -> {url, secret, env, ok, accounts: {org: {quotaGb, resources}}}
owner = {}          # resource uuid -> (target name, org)
assigned = {}       # volume name -> project id
limits = {}         # project id -> applied limit string


def log(msg):
    print(time.strftime('%Y-%m-%dT%H:%M:%S'), msg, flush=True)


def run(cmd):
    return subprocess.run(cmd, capture_output=True, text=True, timeout=600)


def xfs(command):
    r = run(['xfs_quota', '-x', '-c', command, MOUNT])
    if r.returncode != 0:
        raise RuntimeError(f'xfs_quota {command!r}: {r.stderr.strip()[:300]}')
    return r.stdout


METADATA = 'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/identity'
_tokens = {}   # audience -> (token, fetched at)


def identity_token(audience):
    """Google-signed token saying which server this is, for one Launchpad site (valid 1 h; refreshed after 50 min)."""
    tok, at = _tokens.get(audience, (None, 0))
    if tok and time.time() - at < 50 * 60:
        return tok
    url = f'{METADATA}?audience={urllib.parse.quote(audience, safe="")}&format=full'
    with urllib.request.urlopen(urllib.request.Request(url, headers={'Metadata-Flavor': 'Google'}), timeout=10) as r:
        tok = r.read().decode().strip()
    _tokens[audience] = (tok, time.time())
    return tok


def http(target, method, body=None):
    auth = target['secret'] or identity_token(target['url'])
    req = urllib.request.Request(target['url'] + API, method=method, data=json.dumps(body).encode() if body is not None else None,
                                 headers={'Authorization': f"Bearer {auth}", 'Content-Type': 'application/json', 'User-Agent': 'launchpad-storage-agent'})
    with urllib.request.urlopen(req, timeout=20) as r:
        return json.loads(r.read() or b'{}')


def project_id(target_env, org):
    return ENV_BASE.get(target_env, 3_000_000) + int(org)


def refresh():
    """Fetch desired quotas from every Launchpad environment. Keeps the last good state on failure."""
    new_owner = {}
    for name, t in targets.items():
        try:
            d = http(t, 'GET')
            t['env'] = d.get('environment', 'production')
            t['accounts'] = {int(a['org']): {'quotaGb': float(a.get('quotaGb') or 0), 'resources': list(a.get('resources') or [])} for a in d.get('accounts', [])}
            t['ok'] = True
        except Exception as e:  # keep previous accounts
            t['ok'] = False
            log(f'refresh {name} failed: {e}')
        for org, a in t.get('accounts', {}).items():
            for res in a['resources']:
                new_owner[res] = (name, org)
    with lock:
        owner.clear(); owner.update(new_owner)


def volume_path(vol):
    r = run(['docker', 'volume', 'inspect', '-f', '{{.Mountpoint}}', vol])
    return r.stdout.strip() if r.returncode == 0 else None


def claim_for(vol):
    """(project id, limit) for a volume: its account's project, or None when no account claims it."""
    for uuid in UUID.findall(vol):
        with lock:
            o = owner.get(uuid)
        if o:
            name, org = o
            t = targets[name]
            gb = t['accounts'][org]['quotaGb']
            return project_id(t.get('env', 'production'), org), (f'{int(gb * 1024)}m' if gb > 0 else '1m')
    return None


def set_limit(pid, limit):
    if limits.get(pid) != limit:
        xfs(f'limit -p bhard={limit} bsoft={limit} {pid}')
        limits[pid] = limit
        log(f'project {pid}: hard limit {limit}')


def assign(vol, allow_quarantine):
    path = volume_path(vol)
    if not path or not path.startswith(MOUNT + '/'):
        return
    claim = claim_for(vol)
    if claim is None:
        if not allow_quarantine or vol in assigned or not UUID.search(vol):
            return
        claim = (QUARANTINE_ID, QUARANTINE_LIMIT)
    pid, limit = claim
    set_limit(pid, limit)
    if assigned.get(vol) != pid:
        xfs(f'project -s -p {path} {pid}')   # recursive: tags files already there too, and new files inherit
        assigned[vol] = pid
        log(f'volume {vol} -> project {pid}')


def reconcile(allow_quarantine=False):
    r = run(['docker', 'volume', 'ls', '-q'])
    for vol in r.stdout.split():
        try:
            assign(vol, allow_quarantine)
        except Exception as e:
            log(f'assign {vol} failed: {e}')
    # quota changes (plan upgrades/downgrades) for projects already in use
    for name, t in targets.items():
        for org, a in t.get('accounts', {}).items():
            pid = project_id(t.get('env', 'production'), org)
            if pid in assigned.values():
                gb = a['quotaGb']
                try:
                    set_limit(pid, f'{int(gb * 1024)}m' if gb > 0 else '1m')
                except Exception as e:
                    log(f'limit {pid} failed: {e}')


def watch_events():
    """New volumes are claimed before the container that uses them starts."""
    while True:
        p = subprocess.Popen(['docker', 'events', '--format', '{{json .}}', '--filter', 'type=volume', '--filter', 'event=create'], stdout=subprocess.PIPE, text=True)
        for line in p.stdout:
            try:
                vol = json.loads(line).get('Actor', {}).get('ID', '')
                if vol and claim_for(vol) is None:
                    refresh()   # a brand-new app or database: ask Launchpad straight away
                assign(vol, allow_quarantine=all(t.get('ok') for t in targets.values()))
            except Exception as e:
                log(f'event failed: {e}')
        time.sleep(2)


def usage_by_project():
    out = xfs('report -p -b -N')
    used = {}
    for line in out.splitlines():
        m = re.match(r'#?(\d+)\s+(\d+)', line.strip())
        if m:
            used[int(m.group(1))] = int(m.group(2)) * 1024   # KiB blocks
    return used


def report():
    used = usage_by_project()
    for name, t in targets.items():
        if not t.get('ok'):
            continue
        rows = []
        for org, a in t.get('accounts', {}).items():
            pid = project_id(t.get('env', 'production'), org)
            vols = [v for v, p in assigned.items() if p == pid]
            rows.append({'org': org, 'quotaGb': a['quotaGb'] if vols else 0, 'usedBytes': used.get(pid, 0), 'volumes': vols})
        if rows:
            try:
                http(t, 'POST', {'accounts': rows})
            except Exception as e:
                log(f'report {name} failed: {e}')


def mount_has_project_quota():
    for line in open('/proc/mounts'):
        parts = line.split()
        if len(parts) > 3 and parts[1] == MOUNT:
            return parts[2] == 'xfs' and ('prjquota' in parts[3] or 'pquota' in parts[3])
    return False


def main():
    for pair in os.environ.get('LP_TARGETS', '').split():
        name, _, url = pair.partition('=')
        secret = os.environ.get(f'LP_SECRET_{name.upper()}', '')
        if not url.startswith('https://') or (secret and len(secret) < 32):
            sys.exit(f'target {name}: needs an https URL (and LP_SECRET_{name.upper()}, if set, of 32+ characters)')
        targets[name] = {'url': url.rstrip('/'), 'secret': secret, 'accounts': {}, 'ok': False}
    if not targets:
        sys.exit('LP_TARGETS is empty')
    if not mount_has_project_quota():
        sys.exit(f'{MOUNT} must be an XFS mount with prjquota')
    refresh()
    reconcile(allow_quarantine=False)
    threading.Thread(target=watch_events, daemon=True).start()
    last_report = 0.0
    while True:
        time.sleep(REFRESH_S)
        refresh()
        reconcile(allow_quarantine=False)
        if time.time() - last_report >= REPORT_S:
            try:
                report()
            except Exception as e:
                log(f'report failed: {e}')
            last_report = time.time()


if __name__ == '__main__':
    main()
