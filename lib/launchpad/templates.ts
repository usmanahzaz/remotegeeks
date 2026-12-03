import { startLine } from './recipe';
import type { DatabaseConnection, DatabaseEngine } from './provider/types';

/**
 * The catalogue behind "Start from a template": things a customer can put online with one click.
 *
 *  - app:     existing software (WordPress, …). Built from a recipe we write around its official image; its files live
 *             in the app's /data folder, so they survive redeploys and count towards the account's disk space.
 *  - starter: a small working project of our own. Deployed like uploaded files, so the customer can download it,
 *             change it and upload a new version.
 *
 * Pure data and string building (no database, no network), so the gallery, the deploy and the tests share it.
 * Software whose first-run screen is open to whoever finds the address first is only listed once it has a setup
 * lock (see `setupLock` below): new addresses show up in public certificate logs within minutes.
 */

export type TemplateFile = { path: string; content: string };

type Base = {
  slug: string;
  name: string;
  /** One line under the name on the card */
  tagline: string;
  /** Brand logo name (components/launchpad/BrandLogo) or an icon name */
  logo: string;
  /** Smallest memory per app (MB) it runs well in; plans below that can't deploy it */
  minMemoryMb: number;
};

export type AppTemplate = Base & {
  kind: 'app';
  port: number;
  healthCheckPath: string;
  database?: DatabaseEngine;
  /** Shown as "framework" on the app */
  label: string;
  recipe: () => string;
  env: (ctx: { db: DatabaseConnection | null; setupToken: string }) => { key: string; value: string }[];
  /** Where the owner finishes setting it up (and later signs in). The token unlocks the setup lock. */
  admin: { label: string; path: (setupToken: string) => string };
};

export type StarterTemplate = Base & { kind: 'starter'; files: () => TemplateFile[] };
export type Template = AppTemplate | StarterTemplate;

/* ---------------- Recipe helpers ---------------- */

const run = (cmd: string) => `RUN ${JSON.stringify(['sh', '-c', cmd])}`;
/** Writes a file inside the image. Base64, so nothing in the content can end the command or add an instruction. */
const write = (path: string, content: string) => run(`mkdir -p "$(dirname ${path})" && echo ${Buffer.from(content).toString('base64')} | base64 -d > ${path}`);

/* ---------------- WordPress ---------------- */

/**
 * Setup lock: WordPress's installer is open to anyone until somebody completes it. This runs before every request and
 * keeps the installer closed to everyone except a browser that arrived through the owner's link (which carries the
 * token and gets a cookie). Once WordPress is installed the installer refuses on its own, and this does nothing.
 */
export const WORDPRESS_GUARD = `<?php
$lp_token = getenv('LAUNCHPAD_SETUP_TOKEN');
if ($lp_token) {
  if (isset($_GET['lp_setup']) && is_string($_GET['lp_setup']) && hash_equals($lp_token, $_GET['lp_setup'])) {
    setcookie('lp_setup', $lp_token, ['expires' => time() + 86400, 'path' => '/', 'secure' => true, 'httponly' => true, 'samesite' => 'Lax']);
    $_COOKIE['lp_setup'] = $lp_token;
  }
  $lp_path = (string) parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH);
  $lp_cookie = isset($_COOKIE['lp_setup']) && is_string($_COOKIE['lp_setup']) ? $_COOKIE['lp_setup'] : '';
  if (preg_match('#/wp-admin/(install|setup-config)\\.php$#', $lp_path) && !hash_equals($lp_token, $lp_cookie)) {
    http_response_code(403);
    header('Content-Type: text/html; charset=utf-8');
    header('Cache-Control: no-store');
    echo '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Being set up</title>'
      . '<body style="font:16px/1.5 system-ui,sans-serif;max-width:30rem;margin:18vh auto;padding:0 1.25rem;color:#1c1917">'
      . '<h1 style="font-size:1.35rem;margin:0 0 .5rem">This site is being set up</h1>'
      . '<p style="margin:0;color:#57534e">Its owner finishes the setup from their RemoteGeeks dashboard.</p></body></html>';
    exit;
  }
}
`;

const WORDPRESS_PHP_INI = ['auto_prepend_file=/usr/local/lib/launchpad/guard.php', 'upload_max_filesize=64M', 'post_max_size=64M', 'memory_limit=256M', 'max_execution_time=120', ''].join('\n');
const WORDPRESS_APACHE = ['<Directory /data/>', '  Options -Indexes +FollowSymLinks', '  AllowOverride All', '  Require all granted', '</Directory>', 'ServerName localhost', ''].join('\n');

function wordpressRecipe() {
  return [
    'FROM wordpress:6-php8.3-apache',
    write('/usr/local/lib/launchpad/guard.php', WORDPRESS_GUARD),
    write('/usr/local/etc/php/conf.d/launchpad.ini', WORDPRESS_PHP_INI),
    write('/etc/apache2/conf-enabled/launchpad.conf', WORDPRESS_APACHE),
    // The site lives in /data (the app's saved folder), not in the image's own web folder, which is reset on every deploy
    run("sed -ri 's#/var/www/html#/data#g' /etc/apache2/sites-available/*.conf && mkdir -p /data"),
    'WORKDIR /data',
    'EXPOSE 80',
    'ENTRYPOINT []',
    startLine('docker-entrypoint.sh apache2-foreground'),
    '',
  ].join('\n');
}

/* ---------------- Starters ---------------- */

const README = (what: string, edit: string) => `# ${what}

This project was created from a RemoteGeeks Launchpad template.

## Change it

${edit}

## Put your changes online

Zip this folder and upload it from the app's page in your RemoteGeeks dashboard ("Upload a new version").
Leave out node_modules and build output; Launchpad installs and builds for you.
`;

const LANDING_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Your product name</title>
  <meta name="description" content="One sentence that says what you offer and who it is for.">
  <link rel="stylesheet" href="styles.css">
</head>
<body>
  <header class="top">
    <strong class="brand">Your brand</strong>
    <nav><a href="#features">Features</a><a href="#contact" class="button button--small">Get in touch</a></nav>
  </header>

  <main>
    <section class="hero">
      <p class="eyebrow">Now open</p>
      <h1>Say what you do in one clear line.</h1>
      <p class="lead">Add a sentence or two about who it is for and why they should care. Keep it short.</p>
      <a href="#contact" class="button">Get started</a>
    </section>

    <section id="features" class="features">
      <article><h2>First benefit</h2><p>Explain the result your customer gets, not the feature you built.</p></article>
      <article><h2>Second benefit</h2><p>One idea per box. Three boxes is plenty for a first version.</p></article>
      <article><h2>Third benefit</h2><p>Replace this text in index.html, then upload the folder again.</p></article>
    </section>

    <section id="contact" class="contact">
      <h2>Ready to talk?</h2>
      <p>Email us at <a href="mailto:hello@example.com">hello@example.com</a>.</p>
    </section>
  </main>

  <footer class="foot">&copy; <span id="year"></span> Your brand</footer>
  <script>document.getElementById('year').textContent = new Date().getFullYear();</script>
</body>
</html>
`;

const LANDING_CSS = `:root { --ink: #1c1917; --muted: #57534e; --line: #e7e5e4; --accent: #a9502f; --paper: #faf9f7; }
* { box-sizing: border-box; }
body { margin: 0; font: 17px/1.6 system-ui, -apple-system, "Segoe UI", sans-serif; color: var(--ink); background: var(--paper); }
a { color: inherit; }
.top { display: flex; justify-content: space-between; align-items: center; gap: 16px; max-width: 1040px; margin: 0 auto; padding: 20px 24px; }
.top nav { display: flex; align-items: center; gap: 20px; font-size: 15px; }
.top nav a { text-decoration: none; }
.brand { font-size: 18px; letter-spacing: -0.01em; }
.button { display: inline-block; padding: 13px 24px; border-radius: 999px; background: var(--ink); color: #fff; text-decoration: none; font-weight: 600; }
.button--small { padding: 8px 16px; font-size: 14px; }
.hero { max-width: 760px; margin: 0 auto; padding: 88px 24px 72px; text-align: center; }
.eyebrow { margin: 0 0 14px; color: var(--accent); font-size: 14px; font-weight: 600; }
h1 { margin: 0; font-size: clamp(36px, 6vw, 60px); line-height: 1.05; letter-spacing: -0.03em; text-wrap: balance; }
.lead { margin: 20px auto 32px; max-width: 34em; color: var(--muted); font-size: 19px; text-wrap: pretty; }
.features { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 16px; max-width: 1040px; margin: 0 auto; padding: 0 24px 72px; }
.features article { padding: 26px; border: 1px solid var(--line); border-radius: 16px; background: #fff; }
.features h2 { margin: 0 0 8px; font-size: 19px; }
.features p { margin: 0; color: var(--muted); font-size: 15.5px; }
.contact { max-width: 760px; margin: 0 auto; padding: 56px 24px; text-align: center; border-top: 1px solid var(--line); }
.contact h2 { margin: 0 0 8px; font-size: 28px; letter-spacing: -0.02em; }
.contact p { margin: 0; color: var(--muted); }
.foot { padding: 28px 24px 40px; text-align: center; color: var(--muted); font-size: 14px; }
`;

const NEXT_PAGE = `export default function Home() {
  return (
    <main className="wrap">
      <p className="eyebrow">Next.js on Launchpad</p>
      <h1>Your site is live.</h1>
      <p className="lead">Edit <code>app/page.js</code>, zip the folder and upload a new version to see your changes.</p>
      <ul className="cards">
        <li><strong>Pages</strong><span>Add a folder with a page.js inside app/ to create a new page.</span></li>
        <li><strong>Styles</strong><span>Global styles live in app/globals.css.</span></li>
        <li><strong>Server code</strong><span>Add app/api/hello/route.js for an API endpoint.</span></li>
      </ul>
    </main>
  );
}
`;

const NEXT_CSS = `:root { --ink: #1c1917; --muted: #57534e; --line: #e7e5e4; --accent: #a9502f; }
* { box-sizing: border-box; }
body { margin: 0; font: 17px/1.6 system-ui, -apple-system, "Segoe UI", sans-serif; color: var(--ink); background: #faf9f7; }
.wrap { max-width: 880px; margin: 0 auto; padding: 96px 24px; }
.eyebrow { margin: 0 0 12px; color: var(--accent); font-size: 14px; font-weight: 600; }
h1 { margin: 0; font-size: clamp(38px, 6vw, 60px); line-height: 1.05; letter-spacing: -0.03em; }
.lead { margin: 18px 0 40px; max-width: 34em; color: var(--muted); font-size: 19px; }
code { padding: 2px 6px; border-radius: 6px; background: #efedea; font-size: 0.9em; }
.cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 14px; margin: 0; padding: 0; list-style: none; }
.cards li { display: flex; flex-direction: column; gap: 6px; padding: 22px; border: 1px solid var(--line); border-radius: 14px; background: #fff; }
.cards span { color: var(--muted); font-size: 15px; }
`;

const PY_MAIN = `"""A small API. Add your own routes below, then upload the folder again to put them online."""
from datetime import datetime, timezone

from fastapi import FastAPI

app = FastAPI(title="My API")


@app.get("/")
def home():
    return {"message": "Your API is live.", "docs": "/docs"}


@app.get("/time")
def time():
    return {"now": datetime.now(timezone.utc).isoformat()}


@app.get("/hello/{name}")
def hello(name: str):
    return {"hello": name}
`;

/* ---------------- The catalogue ---------------- */

export const TEMPLATES: Template[] = [
  {
    kind: 'app', slug: 'wordpress', name: 'WordPress', label: 'WordPress', logo: 'wordpress',
    tagline: 'A website or blog you edit in the browser. Comes with its own database.',
    minMemoryMb: 1024, port: 80, healthCheckPath: '/wp-includes/images/blank.gif', database: 'mysql',
    recipe: wordpressRecipe,
    env: ({ db, setupToken }) => [
      { key: 'WORDPRESS_DB_HOST', value: db ? `${db.host}:${db.port}` : '' },
      { key: 'WORDPRESS_DB_USER', value: db?.user ?? '' },
      { key: 'WORDPRESS_DB_PASSWORD', value: db?.password ?? '' },
      { key: 'WORDPRESS_DB_NAME', value: db?.database ?? '' },
      { key: 'LAUNCHPAD_SETUP_TOKEN', value: setupToken },
    ],
    admin: { label: 'WordPress admin', path: (t) => `/wp-admin/?lp_setup=${encodeURIComponent(t)}` },
  },
  {
    kind: 'starter', slug: 'landing-page', name: 'Landing page', logo: 'html5', minMemoryMb: 128,
    tagline: 'A one-page site in plain HTML and CSS. Change the words and it’s yours.',
    files: () => [
      { path: 'index.html', content: LANDING_HTML },
      { path: 'styles.css', content: LANDING_CSS },
      { path: 'README.md', content: README('Landing page', 'Open index.html in any editor and replace the text. Colours and spacing are at the top of styles.css.') },
    ],
  },
  {
    kind: 'starter', slug: 'nextjs-site', name: 'Next.js site', logo: 'next.js', minMemoryMb: 512,
    tagline: 'A React website with pages and server code, ready to build on.',
    files: () => [
      { path: 'package.json', content: `${JSON.stringify({ name: 'my-site', version: '1.0.0', private: true, scripts: { dev: 'next dev', build: 'next build', start: 'next start' }, dependencies: { next: '^15.4.0', react: '^19.0.0', 'react-dom': '^19.0.0' }, engines: { node: '>=20' } }, null, 2)}\n` },
      { path: 'next.config.mjs', content: '/** @type {import(\'next\').NextConfig} */\nconst nextConfig = {};\n\nexport default nextConfig;\n' },
      { path: 'app/layout.js', content: 'import \'./globals.css\';\n\nexport const metadata = { title: \'My site\', description: \'Built with Next.js on RemoteGeeks Launchpad.\' };\n\nexport default function RootLayout({ children }) {\n  return (\n    <html lang="en">\n      <body>{children}</body>\n    </html>\n  );\n}\n' },
      { path: 'app/page.js', content: NEXT_PAGE },
      { path: 'app/globals.css', content: NEXT_CSS },
      { path: 'README.md', content: README('Next.js site', 'Run `npm install` and `npm run dev`, then open http://localhost:3000. The home page is app/page.js.') },
    ],
  },
  {
    kind: 'starter', slug: 'python-api', name: 'Python API', logo: 'python', minMemoryMb: 256,
    tagline: 'A FastAPI service with a few example routes and built-in docs.',
    files: () => [
      { path: 'main.py', content: PY_MAIN },
      { path: 'requirements.txt', content: 'fastapi>=0.115,<1\nuvicorn>=0.30,<1\n' },
      { path: 'Procfile', content: 'web: uvicorn main:app --host 0.0.0.0 --port 8000\n' },
      { path: 'README.md', content: README('Python API', 'Run `pip install -r requirements.txt` and `uvicorn main:app --reload`. Routes are in main.py; interactive docs are at /docs.') },
    ],
  },
];

export const findTemplate = (slug: string): Template | null => TEMPLATES.find((t) => t.slug === slug) ?? null;

/** Why this account can't deploy the template right now, in plain words; null when it can. */
export function templateBlocker(t: Template, a: { maxApps: number; apps: number; memoryMb: number; maxDatabases: number; databases: number }): string | null {
  if (a.maxApps <= 0) return 'Choose a plan to deploy this.';
  if (a.apps >= a.maxApps) return `Your plan allows ${a.maxApps} app${a.maxApps === 1 ? '' : 's'}, and ${a.maxApps === 1 ? 'it is' : 'they are'} in use. Delete an app or upgrade to add this one.`;
  if (a.memoryMb < t.minMemoryMb) return `${t.name} needs a bigger plan than yours to run well.`;
  if (t.kind === 'app' && t.database && a.databases >= a.maxDatabases) {
    return a.maxDatabases === 0 ? `${t.name} needs a database, which your plan doesn’t include.` : `${t.name} needs a database, and your plan’s ${a.maxDatabases === 1 ? 'one database is' : `${a.maxDatabases} databases are`} in use. Delete a database or upgrade.`;
  }
  return null;
}
