#!/usr/bin/env python3
"""
RemoteGeeks Launchpad backup agent (runs as root on each app server, next to the storage agent).

For every app it is told about, on the account's schedule, it copies
  - the app's saved folder (Docker volume "<app uuid>-data"), and
  - a dump of each PostgreSQL / MySQL database connected to the app
into the account's own restic repository (encrypted with the account's key, in cloud storage off this server), keeps
them for the plan's number of days, and reports the list back to Launchpad. It also carries out restores asked for in
the portal: it first backs up the app as it is, stops it, puts the files and databases back, and starts it again.

It only makes outgoing HTTPS calls (no open ports) and proves which server it is with a Google-signed identity token
from the Compute Engine metadata server, exactly like the storage agent. Settings in /etc/launchpad-backup-agent.env:
  LP_TARGETS     space-separated "name=url" pairs, e.g. "live=https://portal.remotegeeks.com staging=https://..."
  LP_REPOSITORY  where each account's repository lives; {env} and {org} are filled in,
                 e.g. "gs:remotegeeks-launchpad-backups:/{env}/{org}"
  LP_SECRET_<NAME>  optional: a shared secret instead of the identity token (servers outside Google Cloud, tests)
  LP_WORK        working folder for dumps and restores (default /lpdata/launchpad-backup; never inside a customer volume)
Redis isn't backed up (it holds caches and queues, not a store of record). App code isn't either: it is rebuilt from
GitHub, the uploaded files or the template on every deploy.
"""
import json, os, re, shutil, subprocess, sys, time, urllib.parse, urllib.request

API = '/api/launchpad/agent/backups'
WORK = os.environ.get('LP_WORK', '/lpdata/launchpad-backup')
REPOSITORY = os.environ.get('LP_REPOSITORY', '')
LOOP_S = 20                 # how often Launchpad is asked for restores waiting
DESIRED_S = 300             # how often the full list of accounts and apps is refreshed
SNAPSHOTS_TTL_S = 30 * 60   # cached snapshot list per account
REPORT_ALL_S = 6 * 3600     # every app's list re-sent this often, in case a report was lost
PRUNE_S = 7 * 86400         # unused data is cleaned out of a repository this often
NOTHING_RETRY_S = 30 * 60   # an app with nothing to back up is looked at again after this (or at once if its databases change)
SLACK_S = 10 * 60           # a backup counts as due this much before the schedule says
HOST = 'launchpad'
REF = re.compile(r'^[A-Za-z0-9_.-]{3,80}$')
NICE = ['nice', '-n', '10', 'ionice', '-c2', '-n7']

targets = {}      # name -> {url, secret, desired, fetched}
snap_cache = {}   # (target, org) -> (fetched at, [snapshot])
last_report = {}  # (target, org, app) -> time
last_prune = {}   # (target, org) -> time
nothing = {}      # (target, org, app) -> time it had nothing to back up


def log(msg):
    print(time.strftime('%Y-%m-%dT%H:%M:%S'), msg, flush=True)


def run(cmd, env=None, timeout=3600, stdin=None, stdout=None):
    return subprocess.run(cmd, env=env, timeout=timeout, stdin=stdin, stdout=stdout if stdout is not None else subprocess.PIPE,
                          stderr=subprocess.PIPE, text=stdout is None)


class Fail(Exception):
    """A failure with a message fit for the customer (no paths, keys or engine names)."""


# ---------------- Talking to Launchpad ----------------

METADATA = 'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/identity'
_tokens = {}


def identity_token(audience):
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
                                 headers={'Authorization': f'Bearer {auth}', 'Content-Type': 'application/json', 'User-Agent': 'launchpad-backup-agent'})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.loads(r.read() or b'{}')


# ---------------- Restic ----------------

def repo_for(env, org):
    return REPOSITORY.replace('{env}', re.sub(r'[^a-z0-9-]', '', env.lower()) or 'production').replace('{org}', str(int(org)))


def restic_env(env, org, key):
    e = dict(os.environ)
    for k in [k for k in e if k.startswith('LP_SECRET_')]:
        e.pop(k)
    e.update({'RESTIC_REPOSITORY': repo_for(env, org), 'RESTIC_PASSWORD': key, 'RESTIC_CACHE_DIR': os.path.join(WORK, 'cache')})
    return e


def restic(args, env, timeout=6 * 3600, check=True):
    r = run(NICE + ['restic', '--no-lock' if args[0] == 'snapshots' else '--quiet'] + args, env=env, timeout=timeout)
    if check and r.returncode != 0:
        raise RuntimeError(f'restic {args[0]}: {r.stderr.strip()[-400:]}')
    return r


def ensure_repo(env):
    r = restic(['cat', 'config'], env, timeout=120, check=False)
    if r.returncode == 0:
        return
    err = r.stderr.lower()
    # Only a repository that isn't there gets created: a network or permission error must never start a new one
    # (and restic itself never overwrites an existing repository: init refuses when a config is already there)
    if ('is there a repository' in err or 'repository does not exist' in err) and not any(w in err for w in ('credential', 'permission', 'denied', '403', '401', 'timeout')):
        restic(['init'], env, timeout=300)
        log(f'created repository {env["RESTIC_REPOSITORY"]}')
        return
    raise RuntimeError(f'repository check failed: {r.stderr.strip()[-300:]}')


def tags_of(s):
    out = {}
    for t in s.get('tags') or []:
        k, _, v = t.partition(':')
        out[k] = v
    return out


def snapshots(name, env, org, refresh=False):
    key = (name, org)
    at, lst = snap_cache.get(key, (0, None))
    if lst is not None and not refresh and time.time() - at < SNAPSHOTS_TTL_S:
        return lst
    r = restic(['snapshots', '--json', '--host', HOST], env, timeout=300)
    lst = json.loads(r.stdout or '[]') or []
    snap_cache[key] = (time.time(), lst)
    return lst


def app_snapshots(lst, ref):
    return sorted([s for s in lst if tags_of(s).get('app') == ref], key=lambda s: s['time'])


def report_view(s):
    t = tags_of(s)
    return {'id': s.get('id', ''), 'time': s['time'], 'kind': t.get('kind', 'scheduled'), 'sizeBytes': int(t.get('size', '0') or 0),
            'files': t.get('files') == '1', 'databases': int(t.get('dbs', '0') or 0)}


def parse_time(iso):
    """restic times look like 2026-12-04T03:00:01.123456789+00:00; Python wants at most 6 decimals."""
    m = re.match(r'^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)(\.\d+)?(Z|[+-]\d\d:?\d\d)?$', iso)
    if not m:
        return 0.0
    import datetime
    frac = ((m.group(2) or '.')[1:7]).ljust(6, '0')   # older Pythons accept exactly 6 digits
    frac = '.' + frac
    tz = (m.group(3) or '+00:00').replace('Z', '+00:00')
    if len(tz) == 5:
        tz = tz[:3] + ':' + tz[3:]
    return datetime.datetime.fromisoformat(m.group(1) + frac + tz).timestamp()


def due(lst, ref, every_hours, now=None):
    now = now or time.time()
    mine = app_snapshots(lst, ref)
    if not mine:
        return True
    return now - parse_time(mine[-1]['time']) >= every_hours * 3600 - SLACK_S


# ---------------- What an app has ----------------

def volume_path(ref):
    r = run(['docker', 'volume', 'inspect', '-f', '{{.Mountpoint}}', f'{ref}-data'], timeout=30)
    p = r.stdout.strip() if r.returncode == 0 else ''
    return p if p and os.path.isdir(p) else None


def has_files(path):
    return bool(path) and any(True for _ in os.scandir(path))


def container_env(name):
    r = run(['docker', 'inspect', '-f', '{{json .Config.Env}}', name], timeout=30)
    if r.returncode != 0:
        return None
    return dict(e.split('=', 1) for e in json.loads(r.stdout or '[]') if '=' in e)


def running(name):
    r = run(['docker', 'inspect', '-f', '{{.State.Running}}', name], timeout=30)
    return r.returncode == 0 and r.stdout.strip() == 'true'


DUMP = {
    # Credentials are read inside the database's own container, so they never appear on this server's command lines
    'postgresql': 'exec pg_dump -U "$POSTGRES_USER" -d "${POSTGRES_DB:-$POSTGRES_USER}" --no-owner --no-privileges',
    'mysql': 'D=$(command -v mysqldump || command -v mariadb-dump); exec "$D" -uroot -p"$MYSQL_ROOT_PASSWORD" --single-transaction --quick --routines --triggers --events --add-drop-database --databases "$MYSQL_DATABASE"',
}
LOAD = {
    # One transaction: every schema the app made is emptied (so tables created after the backup don't linger), then the
    # backup is loaded. If anything fails, PostgreSQL rolls it all back and the database is exactly as it was before.
    'postgresql': '{ printf "%s\\n" "$PG_RESET"; sed "s/^CREATE SCHEMA public;$/CREATE SCHEMA IF NOT EXISTS public;/"; } | exec psql --single-transaction -v ON_ERROR_STOP=1 -q -U "$POSTGRES_USER" -d "${POSTGRES_DB:-$POSTGRES_USER}"',
    'mysql': 'M=$(command -v mysql || command -v mariadb); exec "$M" -uroot -p"$MYSQL_ROOT_PASSWORD"',
}


# Drops every schema except PostgreSQL's own, then recreates public (passed to the container as PG_RESET)
PG_RESET = ("DO $$ DECLARE s text; BEGIN FOR s IN SELECT nspname FROM pg_namespace WHERE nspname NOT LIKE 'pg\\_%' "
            "AND nspname <> 'information_schema' LOOP EXECUTE format('DROP SCHEMA %I CASCADE', s); END LOOP; END $$; "
            "CREATE SCHEMA IF NOT EXISTS public;")


def dump_databases(ref, dbs):
    """Dumps each connected database into a folder named after the app; returns (folder, count)."""
    folder = os.path.join(WORK, 'dumps', ref)
    shutil.rmtree(folder, ignore_errors=True)
    os.makedirs(folder, mode=0o700)
    n = 0
    for db in dbs:
        dref, engine = db.get('ref', ''), db.get('engine', '')
        if not REF.match(dref) or engine not in DUMP:
            continue
        if not running(dref):
            raise Fail('A database connected to this app isn’t running, so it couldn’t be backed up.')
        out = os.path.join(folder, f'{dref}.{engine}.sql')
        with open(out, 'wb') as f:
            r = run(['docker', 'exec', dref, 'sh', '-c', DUMP[engine]], stdout=f, timeout=4 * 3600)
        if r.returncode != 0:
            raise RuntimeError(f'dump of {dref} failed: {r.stderr.decode(errors="replace").strip()[-300:]}')
        n += 1
    return folder, n


# ---------------- Backup ----------------

def backup(name, env_name, acct, app, kind='scheduled'):
    """One backup of one app. Returns the snapshot id, or None when the app has nothing to back up."""
    ref, org = app['ref'], acct['org']
    if not REF.match(ref):
        return None
    folder = volume_path(ref)
    dumps, ndb = dump_databases(ref, app.get('databases') or [])
    paths = ([folder] if has_files(folder) else []) + ([dumps] if ndb else [])
    try:
        if not paths:
            return None
        env = restic_env(env_name, org, acct['key'])
        ensure_repo(env)
        size = 0
        for p in paths:
            for root, _, files in os.walk(p):
                for fn in files:
                    try:
                        size += os.lstat(os.path.join(root, fn)).st_size
                    except OSError:
                        pass
        tags = [f'app:{ref}', f'kind:{kind}', f'files:{1 if folder in paths else 0}', f'dbs:{ndb}', f'size:{size}']
        args = ['backup', '--host', HOST, '--json'] + sum((['--tag', t] for t in tags), []) + paths
        r = restic(args, env)
        sid = ''
        for line in (r.stdout or '').splitlines():
            try:
                msg = json.loads(line)
            except ValueError:
                continue
            if msg.get('message_type') == 'summary':
                sid = msg.get('snapshot_id', '')
        log(f'{name} org {org} app {ref}: {kind} backup {sid[:8]} ({size} bytes, {ndb} database(s))')
        return sid or 'unknown'
    finally:
        shutil.rmtree(dumps, ignore_errors=True)


def apply_retention(name, env_name, acct, app_ref):
    env = restic_env(env_name, acct['org'], acct['key'])
    keep = max(1, int(acct['keepDays']))
    restic(['forget', '--host', HOST, '--tag', f'app:{app_ref}', '--group-by', 'host', '--keep-within', f'{keep}d', '--keep-last', '1'], env, timeout=1800)


def report_app(name, env_name, acct, ref, lst=None):
    lst = lst if lst is not None else snapshots(name, restic_env(env_name, acct['org'], acct['key']), acct['org'])
    http(targets[name], 'POST', {'type': 'snapshots', 'org': acct['org'], 'app': ref, 'snapshots': [report_view(s) for s in app_snapshots(lst, ref)]})
    last_report[(name, acct['org'], ref)] = time.time()


def orphans(lst, live_refs, keep_days, now=None):
    """Snapshots of apps that no longer exist, once their newest is older than the plan's number of days."""
    now = now or time.time()
    by_app = {}
    for s in lst:
        ref = tags_of(s).get('app')
        if ref and ref not in live_refs:
            by_app.setdefault(ref, []).append(s)
    out = []
    for ref, ss in by_app.items():
        newest = max(parse_time(s['time']) for s in ss)
        if now - newest > max(1, keep_days) * 86400:
            out += [s['id'] for s in ss]
    return out


def tend_account(name, env_name, acct):
    """Scheduled backups, retention and clean-up for one account."""
    org, keep = acct['org'], int(acct.get('keepDays') or 0)
    if keep <= 0:
        return   # no backups on the plan right now: nothing new is made, nothing is removed
    env = restic_env(env_name, org, acct['key'])
    apps = [a for a in acct.get('apps') or [] if REF.match(a.get('ref', ''))]
    lst = None
    for app in apps:
        handle_jobs(name)   # restores go first: they may be waiting on a customer
        k = (name, org, app['ref'])
        # A database connected since the last look makes the app worth backing up straight away
        nk = (name, org, app['ref'], tuple(sorted(d.get('ref', '') for d in app.get('databases') or [])))
        if time.time() - nothing.get(nk, 0) < NOTHING_RETRY_S:
            continue
        try:
            if lst is None:
                ensure_repo(env)
                lst = snapshots(name, env, org)
            if due(lst, app['ref'], int(acct.get('everyHours') or 24)):
                sid = backup(name, env_name, acct, app)
                if sid is None:
                    nothing[nk] = time.time()
                    continue
                apply_retention(name, env_name, acct, app['ref'])
                lst = snapshots(name, env, org, refresh=True)
                report_app(name, env_name, acct, app['ref'], lst)
            elif time.time() - last_report.get(k, 0) > REPORT_ALL_S:
                report_app(name, env_name, acct, app['ref'], lst)
        except Fail as e:
            log(f'{name} org {org} app {app["ref"]}: {e}')
        except Exception as e:
            log(f'{name} org {org} app {app["ref"]}: backup failed: {e}')
    if lst is None:
        try:
            ensure_repo(env)
            lst = snapshots(name, env, org)
        except Exception as e:
            log(f'{name} org {org}: {e}')
            return
    gone = orphans(lst, {a['ref'] for a in apps}, keep)
    if gone:
        try:
            restic(['forget'] + gone, env, timeout=1800)
            log(f'{name} org {org}: removed {len(gone)} backup(s) of deleted apps')
            snap_cache.pop((name, org), None)
        except Exception as e:
            log(f'{name} org {org}: removing old backups failed: {e}')
    if time.time() - last_prune.get((name, org), 0) > PRUNE_S:
        try:
            restic(['prune'], env, timeout=6 * 3600)
            last_prune[(name, org)] = time.time()
        except Exception as e:
            log(f'{name} org {org}: prune failed: {e}')


# ---------------- Restore ----------------

def app_containers(ref):
    """The app's own containers (named after it), never its databases (those have their own names)."""
    r = run(['docker', 'ps', '-a', '--format', '{{.Names}}'], timeout=30)
    return [n for n in r.stdout.split() if n == ref or n.startswith(ref + '-')]


def replace_folder(src, dest):
    """Empties dest and copies src into it. dest keeps its own disk-quota settings, so new files count as before."""
    for entry in os.scandir(dest):
        if entry.is_dir(follow_symlinks=False):
            shutil.rmtree(entry.path)
        else:
            os.unlink(entry.path)
    r = run(['cp', '-a', src.rstrip('/') + '/.', dest], timeout=6 * 3600)
    if r.returncode != 0:
        if 'quota' in r.stderr.lower() or 'no space' in r.stderr.lower():
            raise Fail('The backup is larger than the free disk space on your plan.')
        raise RuntimeError(f'copy failed: {r.stderr.strip()[-300:]}')


def restore(name, env_name, acct, app, job):
    ref, org = app['ref'], acct['org']
    env = restic_env(env_name, org, acct['key'])
    snap = job['snapshot']
    if not re.match(r'^[a-f0-9]{8,64}$', snap):
        raise Fail('That backup isn’t available any more.')
    r = restic(['snapshots', '--json', snap], env, timeout=300, check=False)
    found = json.loads(r.stdout or '[]') if r.returncode == 0 else []
    if not found or tags_of(found[0]).get('app') != ref:
        raise Fail('That backup isn’t available any more.')
    paths = found[0].get('paths') or []
    dumps_in = next((p for p in paths if p.rstrip('/').endswith(f'/dumps/{ref}')), None)
    folder_in = next((p for p in paths if p != dumps_in), None)

    # 1. A copy of the app as it is now, so the restore can be undone. Without it, nothing is touched.
    try:
        backup(name, env_name, acct, app, kind='before-restore')
    except Fail as e:
        raise Fail('A database connected to this app isn’t running, so nothing was changed. Start it again (redeploying the app does), then try the restore.') if 'isn’t running' in str(e) else e

    # 2. Unpack the backup next to the live data (nothing live is touched yet)
    stage = os.path.join(WORK, 'restore', str(job['id']))
    shutil.rmtree(stage, ignore_errors=True)
    os.makedirs(stage, mode=0o700)
    try:
        restic(['restore', snap, '--target', stage], env)
        live_folder = volume_path(ref)
        if folder_in and not live_folder:
            raise Fail('This app no longer has a saved folder to restore into. Redeploy it, then try again.')
        dump_files = []
        if dumps_in:
            d = stage + dumps_in
            for fn in sorted(os.listdir(d)) if os.path.isdir(d) else []:
                m = re.match(r'^([A-Za-z0-9_.-]+)\.(postgresql|mysql)\.sql$', fn)
                if m:
                    dump_files.append((m.group(1), m.group(2), os.path.join(d, fn)))
        for dref, _, _ in dump_files:
            if not running(dref):
                raise Fail('A database in this backup no longer exists or isn’t running, so nothing was changed.')

        # 3. Stop the app, put files and databases back, start it again
        stopped = [c for c in app_containers(ref) if running(c)]
        for c in stopped:
            run(['docker', 'stop', '-t', '30', c], timeout=120)
        try:
            if folder_in:
                replace_folder(stage + folder_in, live_folder)
            for dref, engine, path in dump_files:
                with open(path, 'rb') as f:
                    extra = ['-e', f'PG_RESET={PG_RESET}'] if engine == 'postgresql' else []
                    rr = run(['docker', 'exec', '-i', *extra, dref, 'sh', '-c', LOAD[engine]], stdin=f, stdout=subprocess.DEVNULL, timeout=4 * 3600)
                if rr.returncode != 0:
                    raise RuntimeError(f'loading {dref} failed: {rr.stderr.decode(errors="replace").strip()[-300:]}')
        finally:
            for c in stopped:
                run(['docker', 'start', c], timeout=120)
        log(f'{name} org {org} app {ref}: restored {snap[:8]} (files: {bool(folder_in)}, databases: {len(dump_files)})')
    finally:
        shutil.rmtree(stage, ignore_errors=True)


def handle_jobs(name):
    t = targets[name]
    try:
        d = http(t, 'GET')
        t['desired'], t['fetched'] = d, time.time()
    except Exception as e:
        log(f'{name}: asking for restores failed: {e}')
        return
    env_name = d.get('environment', 'production')
    accounts = {a['org']: a for a in d.get('accounts', [])}
    for job in d.get('jobs', []):
        acct = accounts.get(job.get('org'))
        app = next((a for a in (acct or {}).get('apps', []) if a['ref'] == job.get('app')), None)
        try:
            http(t, 'POST', {'type': 'job', 'job': job['id'], 'status': 'running'})
            if not acct or not app:
                raise Fail('This app isn’t on this server.')
            restore(name, env_name, acct, app, job)
            http(t, 'POST', {'type': 'job', 'job': job['id'], 'status': 'done'})
        except Fail as e:
            http(t, 'POST', {'type': 'job', 'job': job['id'], 'status': 'failed', 'error': str(e)})
        except Exception as e:
            log(f'{name} job {job.get("id")}: {e}')
            http(t, 'POST', {'type': 'job', 'job': job['id'], 'status': 'failed', 'error': 'Something went wrong on our side. We’ve been told and will look into it.'})
        if acct and app:
            snap_cache.pop((name, acct['org']), None)
            try:
                report_app(name, env_name, acct, app['ref'])
            except Exception as e:
                log(f'{name}: report after restore failed: {e}')


# ---------------- Main loop ----------------

def main():
    for pair in os.environ.get('LP_TARGETS', '').split():
        name, _, url = pair.partition('=')
        secret = os.environ.get(f'LP_SECRET_{name.upper()}', '')
        insecure_ok = os.environ.get('LP_ALLOW_HTTP') == '1'   # local tests only
        if not (url.startswith('https://') or (insecure_ok and url.startswith('http://'))) or (secret and len(secret) < 32):
            sys.exit(f'target {name}: needs an https URL (and LP_SECRET_{name.upper()}, if set, of 32+ characters)')
        targets[name] = {'url': url.rstrip('/'), 'secret': secret, 'desired': None, 'fetched': 0}
    if not targets:
        sys.exit('LP_TARGETS is empty')
    if '{org}' not in REPOSITORY or '{env}' not in REPOSITORY:
        sys.exit('LP_REPOSITORY must contain {env} and {org}, e.g. gs:my-bucket:/{env}/{org}')
    if run(['restic', 'version'], timeout=30).returncode != 0:
        sys.exit('restic is not installed')
    os.makedirs(WORK, mode=0o700, exist_ok=True)
    shutil.rmtree(os.path.join(WORK, 'restore'), ignore_errors=True)   # half-done stages from before a restart
    log(f'started: {", ".join(targets)}; repositories at {REPOSITORY}')
    while True:
        for name in targets:
            handle_jobs(name)
            t = targets[name]
            if t.get('desired') and time.time() - t.get('tended', 0) >= DESIRED_S:
                d = t['desired']
                for acct in d.get('accounts', []):
                    try:
                        tend_account(name, d.get('environment', 'production'), acct)
                    except Exception as e:
                        log(f'{name} org {acct.get("org")}: {e}')
                t['tended'] = time.time()
        time.sleep(LOOP_S)


if __name__ == '__main__':
    main()
