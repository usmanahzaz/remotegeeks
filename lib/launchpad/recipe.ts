/**
 * Build recipe for apps deployed from uploaded files: a Dockerfile that downloads the customer's files (a short-lived
 * signed link to our own archive of them) and builds them the way we detected. GitHub apps don't use this; the
 * build server reads their repository itself.
 *
 * Commands go in as JSON arguments, so nothing a customer types can add instructions of its own to the recipe.
 */

export type RecipeInput = {
  /** 'static' for sites served as files; anything else is run as a program */
  buildPack?: string | null;
  /** e.g. "Node 20", "Python 3.12" (from detection) */
  runtimeVersion?: string | null;
  packageManager?: string | null;
  installCommand?: string | null;
  buildCommand?: string | null;
  startCommand?: string | null;
  publishDirectory?: string | null;
  port: number;
};

export class RecipeError extends Error {}

const sh = (cmd: string) => `RUN ${JSON.stringify(['sh', '-c', cmd])}`;
const clean = (v?: string | null) => (v ?? '').replace(/[\r\n]+/g, ' ').trim();

const FETCH = (url: string) => [
  `ADD ${JSON.stringify([url, '/tmp/src.tgz'])}`,
  sh('mkdir -p /app && tar -xzf /tmp/src.tgz -C /app && rm /tmp/src.tgz'),
];

/**
 * Start line for the app: customers get LAUNCHPAD_URL / LAUNCHPAD_HOST and never see the engine's own variables
 * (same rule as GitHub apps, see provider/coolify.ts).
 */
export function startLine(cmd: string) {
  const simple = !/[;&|<>()`$\n\\"']/.test(cmd);
  const script = `export LAUNCHPAD_URL="$COOLIFY_URL" LAUNCHPAD_HOST="$COOLIFY_FQDN"; for v in $(env | cut -d= -f1 | grep "^COOLIFY_"); do unset "$v"; done; ${simple ? 'exec ' : ''}${cmd}`;
  return `CMD ${JSON.stringify(['sh', '-c', script])}`;
}

/**
 * The server checks an app is up by calling it from inside its container, which needs curl; the slim images don't
 * ship it. First step after FROM, so every upload app shares the one cached layer.
 */
const HEALTH_TOOLS = sh('apt-get update && apt-get install -y --no-install-recommends curl ca-certificates && rm -rf /var/lib/apt/lists/*');

const nodeSetup = (pm?: string | null) => (pm === 'pnpm' || pm === 'yarn' ? [sh('corepack enable')] : pm === 'bun' ? [sh('npm install -g bun')] : []);
const version = (rt: string | null | undefined, fallback: string) => /(\d+(?:\.\d+)?)/.exec(rt ?? '')?.[1] ?? fallback;

/** nginx for static sites: missing pages fall back to index.html when the site is a single-page app. */
function staticServer(from: string, dir: string, spa: boolean) {
  const sub = clean(dir).replace(/^\/+|\/+$/g, '');
  if (sub && !/^[\w./-]+$/.test(sub)) throw new RecipeError('The publish folder can only contain letters, numbers, dots, dashes and slashes.');
  const conf = `server { listen 80; root /usr/share/nginx/html; index index.html; location / { try_files $uri $uri/ ${spa ? '/index.html' : '$uri.html =404'}; } }`;
  return [
    'FROM nginx:1.27-alpine',
    `COPY --from=${from} ${JSON.stringify([`/app/${sub ? `${sub}/` : ''}`, '/usr/share/nginx/html/'])}`,
    sh(`printf '%s\\n' ${JSON.stringify(conf).replace(/\$/g, '\\$')} > /etc/nginx/conf.d/default.conf`),
    'EXPOSE 80',
  ];
}

export function dockerfileFor(input: RecipeInput, bundleUrl: string): { dockerfile: string; port: number; kind: 'static' | 'node' | 'python' } {
  if (!/^https?:\/\/[^\s"']+$/.test(bundleUrl)) throw new RecipeError('The files aren’t available to build from.');
  const install = clean(input.installCommand);
  const build = clean(input.buildCommand);
  const start = clean(input.startCommand);
  const rt = input.runtimeVersion ?? '';

  if (input.buildPack === 'static') {
    if (build) {
      // Built with Node (React, Vue, …), then served as files
      const lines = [`FROM node:${version(rt, '20')}-slim AS build`, 'WORKDIR /app', ...FETCH(bundleUrl), ...nodeSetup(input.packageManager), sh(install || 'npm install'), sh(build), ...staticServer('build', input.publishDirectory || 'dist', true)];
      return { dockerfile: `${lines.join('\n')}\n`, port: 80, kind: 'static' };
    }
    const lines = ['FROM alpine:3.20 AS files', ...FETCH(bundleUrl), ...staticServer('files', input.publishDirectory || '/', false)];
    return { dockerfile: `${lines.join('\n')}\n`, port: 80, kind: 'static' };
  }

  if (/^node/i.test(rt)) {
    if (!start) throw new RecipeError('We couldn’t tell how to start this app. Add a "start" script to package.json.');
    const lines = [
      `FROM node:${version(rt, '20')}-slim`, HEALTH_TOOLS, 'WORKDIR /app', ...FETCH(bundleUrl), ...nodeSetup(input.packageManager),
      sh(install || 'npm install'), ...(build ? [sh(build)] : []),
      `ENV NODE_ENV=production PORT=${input.port} HOSTNAME=0.0.0.0`, `EXPOSE ${input.port}`, startLine(start),
    ];
    return { dockerfile: `${lines.join('\n')}\n`, port: input.port, kind: 'node' };
  }

  if (/^python/i.test(rt)) {
    if (!start) throw new RecipeError('We couldn’t tell how to start this app. Add a file called Procfile with one line, for example: web: python app.py');
    const pip = input.packageManager === 'poetry' ? 'pip install poetry && poetry config virtualenvs.create false && poetry install --no-root' : install || 'pip install -r requirements.txt';
    const lines = [
      `FROM python:${version(rt, '3.12')}-slim`, HEALTH_TOOLS, 'WORKDIR /app', 'ENV PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1 PIP_DISABLE_PIP_VERSION_CHECK=1', ...FETCH(bundleUrl),
      sh(pip), ...(/^gunicorn\b/.test(start) ? [sh('pip install gunicorn')] : []), ...(build ? [sh(build)] : []),
      `ENV PORT=${input.port}`, `EXPOSE ${input.port}`, startLine(start),
    ];
    return { dockerfile: `${lines.join('\n')}\n`, port: input.port, kind: 'python' };
  }

  throw new RecipeError('unsupported');
}

/** Can uploaded files of this kind be deployed? A plain-language reason when not. */
export function uploadSupport(d: { framework: string; frameworkLabel: string; buildPack: string; runtimeVersion: string | null; startCommand: string | null }): string | null {
  if (d.framework === 'docker') return 'This project only has a Dockerfile, and uploads can’t be built from one yet. Uploads work for static sites (index.html), Node apps (package.json) and Python apps (requirements.txt); for a Dockerfile-only project, deploy from GitHub.';
  if (d.buildPack === 'static' || /^node/i.test(d.runtimeVersion ?? '')) return null;
  if (/^python/i.test(d.runtimeVersion ?? '')) return d.startCommand ? null : 'We couldn’t tell how to start this Python app. Add a file called Procfile with one line, for example: web: python app.py';
  if (d.framework === 'unknown') return 'We couldn’t recognise this project. Uploads work for static sites (an index.html at the top), Node apps (package.json) and Python apps (requirements.txt). Check the files are at the top level of the zip.';
  return `${d.frameworkLabel} apps can’t be uploaded yet. Deploy this one from GitHub instead.`;
}
