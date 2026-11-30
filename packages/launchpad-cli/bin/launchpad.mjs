#!/usr/bin/env node
// RemoteGeeks Launchpad CLI. No dependencies; talks to the Launchpad REST API v1 with your token.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline/promises';

const API = (process.env.LAUNCHPAD_API_URL || 'https://portal.remotegeeks.com/api/launchpad/v1').replace(/\/+$/, '');
const CONFIG = path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config'), 'launchpad', 'config.json');
const LINK = '.launchpad.json'; // per-project: { "app": "store-7k2" }

const HELP = `Launchpad by RemoteGeeks

Usage:
  launchpad login [--token rglp_…]     Save your token (create one in Launchpad → AI tools)
  launchpad logout                     Forget the saved token
  launchpad apps                       List your apps
  launchpad link <app>                 Use <app> for commands run in this folder
  launchpad deploy [--app <app>] [--no-wait]   Deploy the latest commit and follow the build
  launchpad status [--app <app>]       Latest deployments
  launchpad logs [--app <app>] [--build] [--lines 100]
  launchpad env list [--app <app>]     Variable names (values are never shown)
  launchpad env set KEY=value [KEY2=value2 …] [--app <app>]
  launchpad env unset KEY [--app <app>]

Environment: LAUNCHPAD_TOKEN overrides the saved token; LAUNCHPAD_API_URL overrides the API address.`;

const c = process.stdout.isTTY ? { dim: (s) => `\x1b[2m${s}\x1b[0m`, red: (s) => `\x1b[31m${s}\x1b[0m`, green: (s) => `\x1b[32m${s}\x1b[0m`, bold: (s) => `\x1b[1m${s}\x1b[0m` } : { dim: (s) => s, red: (s) => s, green: (s) => s, bold: (s) => s };
const die = (msg, code = 1) => { console.error(c.red(`✖ ${msg}`)); process.exit(code); };

export function parseArgs(argv) {
  const out = { _: [], flags: {} };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const [k, v] = a.slice(2).split('=');
      if (v !== undefined) out.flags[k] = v;
      else if (argv[i + 1] && !argv[i + 1].startsWith('--') && !['no-wait', 'build', 'help'].includes(k)) out.flags[k] = argv[++i];
      else out.flags[k] = true;
    } else out._.push(a);
  }
  return out;
}

function readJson(file) { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; } }
function token() {
  const t = process.env.LAUNCHPAD_TOKEN || readJson(CONFIG)?.token;
  if (!t) die('Not logged in. Run: launchpad login');
  return t;
}
function appRef(flags) {
  const ref = flags.app || readJson(path.resolve(LINK))?.app;
  if (!ref) die(`Which app? Pass --app <app>, or run: launchpad link <app>`);
  return ref;
}

async function api(method, p, body) {
  let res;
  try {
    res = await fetch(API + p, { method, headers: { Authorization: `Bearer ${token()}`, 'Content-Type': 'application/json', 'User-Agent': 'launchpad-cli/0.1' }, body: body ? JSON.stringify(body) : undefined });
  } catch { die(`Couldn’t reach Launchpad at ${API}. Check your connection.`); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) die(data?.error?.message || `Request failed (${res.status})`);
  return data.data;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function follow(id) {
  let since = 0;
  let last = '';
  for (;;) {
    const chunk = await api('GET', `/deployments/${id}/logs?since=${since}`);
    for (const l of chunk.lines) console.log(l.level === 'error' ? c.red(l.text) : l.text);
    since = chunk.next;
    if (chunk.status !== last) { last = chunk.status; if (!['live', 'failed', 'cancelled', 'superseded'].includes(last)) console.log(c.dim(`… ${last}`)); }
    if (chunk.done) break;
    await sleep(1500);
  }
  const d = await api('GET', `/deployments/${id}`);
  if (d.status === 'live') console.log(c.green(`✔ Live`));
  else {
    console.log(c.red(`✖ ${d.status}${d.error ? `: ${d.error.summary}` : ''}`));
    if (d.error?.hint) console.log(d.error.hint);
    process.exit(1);
  }
}

async function main() {
  const { _: [cmd, sub, ...rest], flags } = parseArgs(process.argv.slice(2));
  if (!cmd || flags.help || cmd === 'help') return console.log(HELP);

  switch (cmd) {
    case 'login': {
      let t = typeof flags.token === 'string' ? flags.token : '';
      if (!t) {
        const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
        t = (await rl.question('Paste your Launchpad token (Launchpad → AI tools): ')).trim();
        rl.close();
      }
      if (!/^rglp_[A-Za-z0-9]{40}$/.test(t)) die('That doesn’t look like a Launchpad token (it starts with rglp_).');
      process.env.LAUNCHPAD_TOKEN = t;
      const projects = await api('GET', '/apps');
      fs.mkdirSync(path.dirname(CONFIG), { recursive: true });
      fs.writeFileSync(CONFIG, JSON.stringify({ token: t }), { mode: 0o600 });
      return console.log(c.green(`✔ Logged in. ${projects.reduce((n, p) => n + p.apps.length, 0)} app(s) available.`));
    }
    case 'logout': fs.rmSync(CONFIG, { force: true }); return console.log('Logged out.');
    case 'apps': {
      const projects = await api('GET', '/apps');
      if (!projects.length) return console.log('No apps yet. Create one in Launchpad first.');
      for (const p of projects) {
        console.log(c.bold(p.project));
        for (const a of p.apps) console.log(`  ${a.ref.padEnd(28)} ${a.status.padEnd(10)} ${a.url ?? ''}`);
      }
      return;
    }
    case 'link': {
      if (!sub) die('Usage: launchpad link <app>');
      await api('GET', `/apps/${encodeURIComponent(sub)}`);
      fs.writeFileSync(path.resolve(LINK), JSON.stringify({ app: sub }, null, 2) + '\n');
      return console.log(c.green(`✔ This folder now deploys to ${sub}.`));
    }
    case 'deploy': {
      const ref = appRef(flags);
      const d = await api('POST', `/apps/${encodeURIComponent(ref)}/deploy`);
      console.log(`Deploying ${ref}${d.commit ? ` @ ${d.commit}` : ''} (deployment #${d.id})`);
      if (flags['no-wait']) return;
      return follow(d.id);
    }
    case 'status': {
      const list = await api('GET', `/apps/${encodeURIComponent(appRef(flags))}/deployments`);
      for (const d of list.slice(0, 10)) console.log(`#${String(d.id).padEnd(6)} ${d.status.padEnd(11)} ${(d.commit ?? '').padEnd(9)} ${d.message ?? ''}`);
      return;
    }
    case 'logs': {
      const ref = appRef(flags);
      if (flags.build) {
        const [latest] = await api('GET', `/apps/${encodeURIComponent(ref)}/deployments`);
        if (!latest) return console.log('No deployments yet.');
        return follow(latest.id);
      }
      const lines = await api('GET', `/apps/${encodeURIComponent(ref)}/logs?lines=${Number(flags.lines) || 100}`);
      for (const l of lines) console.log(`${c.dim(l.at)} ${l.level === 'error' ? c.red(l.text) : l.text}`);
      return;
    }
    case 'env': {
      const ref = appRef(flags);
      if (sub === 'list' || !sub) {
        const vars = await api('GET', `/apps/${encodeURIComponent(ref)}/env`);
        return vars.length ? vars.forEach((v) => console.log(v.key)) : console.log('No variables.');
      }
      if (sub === 'set') {
        if (!rest.length) die('Usage: launchpad env set KEY=value');
        for (const pair of rest) {
          const i = pair.indexOf('=');
          if (i < 1) die(`“${pair}” should look like KEY=value`);
          await api('PUT', `/apps/${encodeURIComponent(ref)}/env/${encodeURIComponent(pair.slice(0, i))}`, { value: pair.slice(i + 1) });
          console.log(c.green(`✔ ${pair.slice(0, i)} saved`));
        }
        return console.log(c.dim('Redeploy to apply: launchpad deploy'));
      }
      if (sub === 'unset') {
        for (const key of rest) { await api('DELETE', `/apps/${encodeURIComponent(ref)}/env/${encodeURIComponent(key)}`); console.log(`✔ ${key} deleted`); }
        return;
      }
      return die(`Unknown: env ${sub}`);
    }
    default: die(`Unknown command “${cmd}”. Run: launchpad help`);
  }
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('launchpad.mjs') || process.argv[1]?.endsWith('/launchpad')) main();
