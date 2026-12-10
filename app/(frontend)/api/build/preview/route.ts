/**
 * The builder's live preview. It runs on its own address (BUILD_PREVIEW_ORIGIN, a domain that never gets our sign-in
 * cookies), or, where that isn't set up, in a sandboxed frame on ours; either way the AI-written code can't read the
 * customer's session or call our API as them. Only the builder screen (our own addresses) may frame it or send it files. The builder screen sends it the project's files; it compiles them in the
 * browser with esbuild (WebAssembly), loads packages from esm.sh, styles with Tailwind's browser build, and runs the
 * site. No preview server: the customer's own browser does the work.
 *
 * Versions match lib/build/template.ts (React) and the installed esbuild.
 */

const ESBUILD = '0.25.12';
const TAILWIND = '4.1.14';
const REACT = '19.2.0';

import { builderOrigins } from '@/lib/build/flags';
import { PREVIEW_SWAPS } from '@/lib/build/backend';
import { PREVIEW_PINS } from '@/lib/build/template';

/** JSON that is safe inside a <script> */
const inline = (v: unknown) => JSON.stringify(v).replace(/</g, '\\u003c');

const page = (parents: string[]) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Preview</title>
<script type="importmap">${JSON.stringify({
  imports: {
    react: `https://esm.sh/react@${REACT}`,
    'react/jsx-runtime': `https://esm.sh/react@${REACT}/jsx-runtime`,
    'react/jsx-dev-runtime': `https://esm.sh/react@${REACT}/jsx-dev-runtime`,
    'react-dom': `https://esm.sh/react-dom@${REACT}?external=react`,
    'react-dom/client': `https://esm.sh/react-dom@${REACT}/client?external=react`,
  },
})}</script>
<script src="https://cdn.jsdelivr.net/npm/@tailwindcss/browser@${TAILWIND}"></script>
<style>
  #rg-status { position: fixed; inset: 0; display: grid; place-items: center; font: 15px/1.5 system-ui, sans-serif; color: #6b6a65; background: #faf9f5; z-index: 2147483646; }
  #rg-error { position: fixed; inset: auto 12px 12px 12px; max-height: 45vh; overflow: auto; padding: 14px 16px; border-radius: 12px; background: #2b1a14; color: #ffd9cc; font: 12.5px/1.5 ui-monospace, monospace; white-space: pre-wrap; z-index: 2147483647; display: none; }
</style>
</head>
<body>
<div id="rg-status">Loading preview…</div>
<div id="rg-error"></div>
<div id="root"></div>
<script type="module">
import * as esbuild from 'https://unpkg.com/esbuild-wasm@${ESBUILD}/esm/browser.min.js';

const statusEl = document.getElementById('rg-status');
const errorEl = document.getElementById('rg-error');
const PARENTS = ${JSON.stringify(parents)};
// Messages only go to the builder screen. A sandboxed frame has no origin of its own, but its parent does.
const tell = (msg) => PARENTS.forEach((o) => parent.postMessage({ source: 'rg-preview', ...msg }, o));
function showError(text) {
  errorEl.textContent = text;
  errorEl.style.display = 'block';
  statusEl.style.display = 'none';
  tell({ type: 'error', text: String(text).slice(0, 4000) });
}
window.addEventListener('error', (e) => showError(e.error?.stack || e.message));
window.addEventListener('unhandledrejection', (e) => showError(e.reason?.stack || String(e.reason)));

const ready = esbuild.initialize({ wasmURL: 'https://unpkg.com/esbuild-wasm@${ESBUILD}/esbuild.wasm' });
const EXT = ['', '.jsx', '.js', '.tsx', '.ts', '/index.jsx', '/index.js'];
// Database and sign-in (lib/build/backend.ts): the server code runs here in the browser, with these two files swapped
// for browser versions that keep the preview's test data in this browser, per project
const SWAPS = ${inline(PREVIEW_SWAPS)};
const REACT_SPECS = /^(react|react-dom)(\\/|$)/;
const PINS = ${JSON.stringify(PREVIEW_PINS)};

function join(dir, rel) {
  const parts = (dir ? dir.split('/') : []);
  for (const p of rel.split('/')) {
    if (p === '' || p === '.') continue;
    if (p === '..') parts.pop(); else parts.push(p);
  }
  return parts.join('/');
}

/** Calls to /api/... go to the project's server code running in this page, not over the network. */
function serveApi(app) {
  const network = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const req = new Request(input, init);
    const url = new URL(req.url);
    if (url.host !== location.host || !url.pathname.startsWith('/api/')) return network(input, init);
    try {
      return await app.fetch(req);
    } catch (err) {
      return new Response(JSON.stringify({ error: String(err && err.message || err) }), { status: 500, headers: { 'Content-Type': 'application/json' } });
    }
  };
}

async function build(entry, files, deps) {
  const out = await esbuild.build({ entryPoints: [entry], bundle: true, write: false, format: 'esm', jsx: 'automatic', target: 'es2022', plugins: [projectPlugin(files, deps)], logLevel: 'silent' })
    .catch((err) => { showError((err.errors || []).map((e) => (e.location ? e.location.file + ':' + e.location.line + '  ' : '') + e.text).join('\\n') || String(err)); return null; });
  return out && URL.createObjectURL(new Blob([out.outputFiles[0].text], { type: 'text/javascript' }));
}

async function run(files, deps, project) {
  await ready;
  if (files['server/app.js']) {
    globalThis.__RG_PROJECT__ = String(project || 'project');
    const server = await build('server/app.js', files, deps);
    if (!server) return;
    serveApi((await import(server)).default);
  }
  const out = await build('src/main.jsx', files, deps);
  if (!out) return;
  window.__PREVIEW__ = true;
  const title = (files['index.html'] || '').match(/<title>([^<]*)<\\/title>/);
  if (title) document.title = title[1];
  // The site's Google Fonts (link tags in its index.html), so the preview shows the real typefaces
  const siteHead = new DOMParser().parseFromString(files['index.html'] || '', 'text/html').head;
  for (const l of siteHead.querySelectorAll('link[href^="https://fonts.googleapis.com/"], link[href^="https://fonts.gstatic.com"]')) document.head.appendChild(document.importNode(l, true));
  try {
    await import(out);
    statusEl.style.display = 'none';
    tell({ type: 'ok' });
  } catch (err) {
    showError(err?.stack || String(err));
  }
}

function projectPlugin(files, deps) {
  return {
    name: 'project',
    setup(b) {
      b.onResolve({ filter: /.*/ }, (args) => {
        const spec = args.path;
        if (args.kind === 'entry-point') return { path: spec, namespace: 'p' };
        if (spec.startsWith('.') || spec.startsWith('/')) {
          const dir = args.importer.includes('/') ? args.importer.slice(0, args.importer.lastIndexOf('/')) : '';
          const base = spec.startsWith('/') ? spec.slice(1) : join(dir, spec);
          const hit = EXT.map((e) => base + e).find((p) => p in files);
          if (!hit) return { errors: [{ text: 'Can\\'t find ' + spec + ' (imported from ' + args.importer + ')' }] };
          return { path: hit, namespace: 'p' };
        }
        if (/^https?:/.test(spec)) return { path: spec, external: true };
        if (REACT_SPECS.test(spec)) return { path: spec, external: true };
        const name = spec.startsWith('@') ? spec.split('/').slice(0, 2).join('/') : spec.split('/')[0];
        const sub = spec.slice(name.length);
        const version = deps[name];
        if (!version) return { errors: [{ text: 'The package "' + name + '" isn\\'t installed.' }] };
        const pin = PINS[name + '@' + version];
        return { path: 'https://esm.sh/' + name + '@' + version + sub + '?external=react,react-dom' + (pin ? '&deps=' + pin : ''), external: true };
      });
      b.onLoad({ filter: /.*/, namespace: 'p' }, (args) => {
        const text = SWAPS[args.path] ?? files[args.path];
        if (args.path.endsWith('.css')) {
          const css = text.replace(/@import\\s+["']tailwindcss["'];?/g, '');
          return { contents: 'const s=document.createElement("style");s.type="text/tailwindcss";s.textContent=' + JSON.stringify(css) + ';document.head.appendChild(s);', loader: 'js' };
        }
        if (args.path.endsWith('.json')) return { contents: text, loader: 'json' };
        if (args.path.endsWith('.svg')) return { contents: 'export default ' + JSON.stringify('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(text)), loader: 'js' };
        const loader = args.path.endsWith('.tsx') ? 'tsx' : args.path.endsWith('.ts') ? 'ts' : 'jsx';
        return { contents: text, loader };
      });
    },
  };
}

let started = false;
window.addEventListener('message', (e) => {
  if (e.source !== parent || !PARENTS.includes(e.origin) || started) return;
  const d = e.data;
  if (!d || d.source !== 'rg-builder' || d.type !== 'files' || typeof d.files !== 'object') return;
  started = true;
  run(d.files, d.deps || {}, d.project).catch((err) => showError(err?.stack || String(err)));
});
tell({ type: 'ready' });
</script>
</body>
</html>`;

export function GET() {
  const parents = builderOrigins();
  return new Response(page(parents), {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'public, max-age=300',
      'X-Robots-Tag': 'noindex',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'Content-Security-Policy': `frame-ancestors ${parents.join(' ')}; base-uri 'none'; form-action 'none'`,
    },
  });
}
