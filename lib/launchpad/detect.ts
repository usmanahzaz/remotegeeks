import type { BuildPack } from './provider/types';

/**
 * Works out how to build and run a repository from its files (read through the GitHub API, or the
 * demo repos). Every value says whether it was *detected* from a file or *assumed* as a default,
 * so the review screen can show the customer what to double-check.
 */

export type Origin = 'detected' | 'assumed';
export type DetectedEnv = { key: string; example: string; required: boolean };

export type Detection = {
  framework: string; // id, e.g. "nextjs"
  frameworkLabel: string; // e.g. "Next.js"
  buildPack: BuildPack;
  packageManager: string | null;
  runtimeVersion: string | null;
  installCommand: string | null;
  buildCommand: string | null;
  startCommand: string | null;
  publishDirectory: string | null;
  dockerfilePath: string | null;
  port: number;
  env: DetectedEnv[];
  origin: Partial<Record<'framework' | 'packageManager' | 'runtimeVersion' | 'installCommand' | 'buildCommand' | 'startCommand' | 'port' | 'publishDirectory', Origin>>;
  notes: string[];
};

type Files = { has: (path: string) => boolean; read: (path: string) => string | null };

const json = (s: string | null): Record<string, unknown> | null => {
  if (!s) return null;
  try { return JSON.parse(s) as Record<string, unknown>; } catch { return null; }
};

export function parseEnvExample(text: string): DetectedEnv[] {
  const out: DetectedEnv[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const m = /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(line);
    if (!m) continue;
    const value = m[2].replace(/^['"]|['"]$/g, '').trim();
    if (!out.some((e) => e.key === m[1])) out.push({ key: m[1], example: value, required: value === '' });
  }
  return out;
}

function nodePackageManager(f: Files): { pm: string; install: string; run: (s: string) => string } {
  if (f.has('pnpm-lock.yaml')) return { pm: 'pnpm', install: 'pnpm install --frozen-lockfile', run: (s) => `pnpm ${s}` };
  if (f.has('yarn.lock')) return { pm: 'yarn', install: 'yarn install --frozen-lockfile', run: (s) => `yarn ${s}` };
  if (f.has('bun.lockb') || f.has('bun.lock')) return { pm: 'bun', install: 'bun install', run: (s) => `bun run ${s}` };
  return { pm: 'npm', install: f.has('package-lock.json') ? 'npm ci' : 'npm install', run: (s) => `npm run ${s}` };
}

/** A port the code clearly listens on: listen(8080) or PORT || 8080. */
function portInSource(src: string | null): number | null {
  if (!src) return null;
  const m = /\.listen\(\s*(\d{2,5})\b/.exec(src) ?? /PORT\s*(?:\|\||\?\?)\s*(\d{2,5})\b/.exec(src);
  const n = m ? Number(m[1]) : NaN;
  return n > 0 && n < 65536 ? n : null;
}

export function detectFramework(f: Files): Detection {
  const d: Detection = {
    framework: 'unknown', frameworkLabel: 'Unknown', buildPack: 'nixpacks', packageManager: null, runtimeVersion: null,
    installCommand: null, buildCommand: null, startCommand: null, publishDirectory: null, dockerfilePath: null,
    port: 3000, env: [], origin: { port: 'assumed' }, notes: [],
  };
  for (const name of ['.env.example', '.env.sample', '.env.template', 'env.example']) {
    const t = f.read(name);
    if (t) { d.env = parseEnvExample(t); d.notes.push(`Variables read from ${name}`); break; }
  }

  // Dockerfile wins: the customer already decided how to build and run it.
  if (f.has('Dockerfile')) {
    const df = f.read('Dockerfile') ?? '';
    const expose = /^\s*EXPOSE\s+(\d{2,5})/im.exec(df);
    Object.assign(d, { framework: 'docker', frameworkLabel: 'Docker', buildPack: 'dockerfile', dockerfilePath: '/Dockerfile' });
    d.origin.framework = 'detected';
    if (expose) { d.port = Number(expose[1]); d.origin.port = 'detected'; } else d.notes.push('No EXPOSE line in the Dockerfile, so port 3000 is assumed.');
    return d;
  }

  const pj = json(f.read('package.json'));
  if (pj) {
    const deps = { ...(pj.dependencies as object), ...(pj.devDependencies as object) } as Record<string, string>;
    const scripts = (pj.scripts ?? {}) as Record<string, string>;
    const pm = nodePackageManager(f);
    d.packageManager = pm.pm; d.origin.packageManager = 'detected';
    d.installCommand = pm.install; d.origin.installCommand = 'detected';
    const engines = (pj.engines as Record<string, string> | undefined)?.node ?? f.read('.nvmrc')?.trim() ?? f.read('.node-version')?.trim();
    const major = engines ? /(\d{2})/.exec(engines)?.[1] : null;
    d.runtimeVersion = `Node ${major ?? '20'}`; d.origin.runtimeVersion = major ? 'detected' : 'assumed';
    const setNode = (id: string, label: string) => { d.framework = id; d.frameworkLabel = label; d.origin.framework = 'detected'; };
    const build = scripts.build ? pm.run('build') : null;

    if (deps.next) {
      setNode('nextjs', 'Next.js');
      d.buildCommand = build ?? `${pm.pm === 'npm' ? 'npx' : pm.pm} next build`; d.origin.buildCommand = build ? 'detected' : 'assumed';
      d.startCommand = scripts.start ? pm.run('start') : 'npx next start'; d.origin.startCommand = scripts.start ? 'detected' : 'assumed';
      d.port = 3000; d.origin.port = 'detected';
      d.notes.push('Next.js listens on port 3000 unless PORT is set; Launchpad sets PORT for you.');
    } else if (deps.nuxt) {
      setNode('nuxt', 'Nuxt');
      d.buildCommand = build ?? 'npx nuxt build'; d.origin.buildCommand = build ? 'detected' : 'assumed';
      d.startCommand = 'node .output/server/index.mjs'; d.origin.startCommand = 'detected';
      d.port = 3000; d.origin.port = 'detected';
    } else if ((deps.vite || deps['react-scripts'] || deps['@vue/cli-service']) && !scripts.start) {
      const vue = !!deps.vue;
      setNode(vue ? 'vue' : 'react', vue ? 'Vue (static)' : 'React (static)');
      d.buildPack = 'static';
      d.buildCommand = build ?? pm.run('build'); d.origin.buildCommand = build ? 'detected' : 'assumed';
      d.publishDirectory = deps['react-scripts'] ? 'build' : 'dist'; d.origin.publishDirectory = 'detected';
      d.port = 80; d.origin.port = 'detected';
      d.notes.push('Built once and served as static files, so no start command is needed.');
    } else {
      const main = typeof pj.main === 'string' ? pj.main : 'index.js';
      const src = f.read(main) ?? f.read('server.js') ?? f.read('index.js') ?? f.read('src/index.js');
      setNode(deps.express ? 'express' : 'node', deps.express ? 'Express' : 'Node.js');
      d.buildCommand = build; if (build) d.origin.buildCommand = 'detected';
      d.startCommand = scripts.start ? pm.run('start') : `node ${main}`; d.origin.startCommand = scripts.start ? 'detected' : 'assumed';
      const port = portInSource(src);
      if (port) { d.port = port; d.origin.port = 'detected'; } else d.notes.push('Couldn’t find the port in your code, so 3000 is assumed. Read process.env.PORT to be safe.');
    }
    return d;
  }

  const composer = json(f.read('composer.json'));
  if (composer) {
    const req = (composer.require ?? {}) as Record<string, string>;
    const laravel = !!req['laravel/framework'];
    Object.assign(d, { framework: laravel ? 'laravel' : 'php', frameworkLabel: laravel ? 'Laravel' : 'PHP', packageManager: 'composer', installCommand: 'composer install --no-dev --optimize-autoloader', port: 80 });
    Object.assign(d.origin, { framework: 'detected', packageManager: 'detected', installCommand: 'assumed', port: 'detected' });
    const php = req.php ? /(\d\.\d)/.exec(req.php)?.[1] : null;
    d.runtimeVersion = `PHP ${php ?? '8.3'}`; d.origin.runtimeVersion = php ? 'detected' : 'assumed';
    if (laravel) d.notes.push('Laravel needs APP_KEY. Generate one with `php artisan key:generate --show`.');
    return d;
  }

  const reqs = f.read('requirements.txt') ?? '';
  const pyproject = f.read('pyproject.toml') ?? '';
  if (reqs || pyproject) {
    const all = `${reqs}\n${pyproject}`.toLowerCase();
    const django = /\bdjango\b/.test(all);
    const flask = /\bflask\b/.test(all);
    d.framework = django ? 'django' : flask ? 'flask' : 'python';
    d.frameworkLabel = django ? 'Django' : flask ? 'Flask' : 'Python';
    d.origin.framework = 'detected';
    d.packageManager = pyproject.includes('[tool.poetry]') ? 'poetry' : 'pip'; d.origin.packageManager = 'detected';
    d.installCommand = d.packageManager === 'poetry' ? 'poetry install --no-root' : 'pip install -r requirements.txt'; d.origin.installCommand = 'detected';
    const rt = /python-(\d\.\d+)/.exec(f.read('runtime.txt') ?? '')?.[1] ?? f.read('.python-version')?.trim().match(/^\d\.\d+/)?.[0];
    d.runtimeVersion = `Python ${rt ?? '3.12'}`; d.origin.runtimeVersion = rt ? 'detected' : 'assumed';
    const procfile = /^web:\s*(.+)$/m.exec(f.read('Procfile') ?? '')?.[1]?.trim();
    if (procfile) { d.startCommand = procfile; d.origin.startCommand = 'detected'; }
    else if (django) { d.startCommand = 'gunicorn config.wsgi --bind 0.0.0.0:$PORT'; d.origin.startCommand = 'assumed'; }
    else if (flask) { d.startCommand = 'gunicorn app:app --bind 0.0.0.0:$PORT'; d.origin.startCommand = 'assumed'; }
    d.port = 8000; d.origin.port = 'assumed';
    d.notes.push('Port 8000 is assumed. If your app uses a different port, change it before deploying.');
    return d;
  }

  if (f.has('index.html')) {
    Object.assign(d, { framework: 'static', frameworkLabel: 'Static site', buildPack: 'static', publishDirectory: '/', port: 80 });
    Object.assign(d.origin, { framework: 'detected', port: 'detected', publishDirectory: 'detected' });
    return d;
  }

  d.notes.push('We couldn’t recognise this project. Add a Dockerfile, or fill in the commands yourself.');
  return d;
}
