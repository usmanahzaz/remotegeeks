/**
 * The fixed starting point of every Build project. One stack (React + Vite + Tailwind) so the AI is reliable and
 * every project deploys the same way: Launchpad builds it with `npm install && npm run build` and serves dist/.
 * Plain, standard code with no RemoteGeeks parts, so the customer can take it anywhere.
 *
 * Routing: src/main.jsx picks the router. In the builder's preview (a sandboxed frame that can't change its address)
 * it uses an in-memory router; everywhere else the normal browser router.
 */

import { BACKEND_LOCKED, BACKEND_PACKAGES, README_BACKEND, backendFiles } from './backend';

export type Files = Record<string, string>;

/** Packages the AI may add, with the versions the preview and the build use. Anything else is refused. */
export const PACKAGES: Record<string, string> = {
  react: '19.2.0',
  'react-dom': '19.2.0',
  'react-router-dom': '7.9.4',
  'lucide-react': '0.546.0',
  clsx: '2.1.1',
  'date-fns': '4.1.0',
  recharts: '3.2.1',
  'framer-motion': '12.23.24',
};

/**
 * The preview loads each package at its exact version from esm.sh, which picks the newest match for the package's own
 * dependencies. When those move on and drop something the package needs, the preview breaks (framer-motion 12.23.24
 * with motion-dom 12.43: "does not provide an export named 'activeAnimations'"). These pin them to versions that work.
 * Live sites aren't affected: npm installs a newer framer-motion together with its matching motion-dom.
 */
export const PREVIEW_PINS: Record<string, string> = {
  'framer-motion@12.23.24': 'motion-dom@12.23.23,motion-utils@12.23.6',
};

const DEV_PACKAGES: Record<string, string> = {
  vite: '7.1.10',
  '@vitejs/plugin-react': '5.0.4',
  tailwindcss: '4.1.14',
  '@tailwindcss/vite': '4.1.14',
};

export const BASE_DEPENDENCIES = ['react', 'react-dom', 'react-router-dom', 'lucide-react'];

/**
 * package.json. With a backend (database and sign-in, see backend.ts) it is a Node app: `npm start` runs
 * server/index.js, which serves the API and the built pages. Without, Launchpad serves the built files.
 */
export function packageJson(name: string, deps: string[] = BASE_DEPENDENCIES, backend = false): string {
  const dependencies = Object.fromEntries([
    ...[...new Set([...BASE_DEPENDENCIES, ...deps])].filter((d) => PACKAGES[d]).map((d) => [d, `^${PACKAGES[d]}`]),
    ...(backend ? Object.entries(BACKEND_PACKAGES).map(([d, v]) => [d, `^${v}`]) : []),
  ].sort(([a], [b]) => (a < b ? -1 : 1)));
  return `${JSON.stringify({
    name: slugName(name),
    private: true,
    version: '1.0.0',
    type: 'module',
    ...(backend ? { main: 'server/index.js', engines: { node: '>=24' } } : {}),
    scripts: backend
      ? { dev: 'vite', build: 'vite build', start: 'node server/index.js', server: 'node --watch server/index.js' }
      : { dev: 'vite', build: 'vite build', preview: 'vite preview' },
    dependencies,
    devDependencies: Object.fromEntries(Object.entries(DEV_PACKAGES).map(([k, v]) => [k, `^${v}`])),
  }, null, 2)}\n`;
}

export const viteConfig = (backend = false) => `import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],${backend ? `
  // While working locally (npm run dev), the pages call the server started with npm run server
  server: { proxy: { '/api': 'http://localhost:3000' } },` : ''}
});
`;

/** Adds the database and sign-in (backend.ts) to a project. Safe to call again: the AI's routes are kept. */
export function withBackend(files: Files, name: string, deps: string[]): Files {
  const readme = files['README.md'] ?? '';
  return {
    ...files,
    ...backendFiles(files),
    'package.json': packageJson(name, deps, true),
    'vite.config.js': viteConfig(true),
    'README.md': readme.includes('## Database and sign-in') ? readme : `${readme.trimEnd()}\n${README_BACKEND}`,
  };
}

export const slugName = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50) || 'my-site';

/** Files the AI must not change: the build setup and the router switch. */
export const LOCKED = new Set(['package.json', 'vite.config.js', 'src/main.jsx', ...BACKEND_LOCKED]);

export function starterFiles(name: string): Files {
  return {
    'package.json': packageJson(name),
    'vite.config.js': viteConfig(),
    'index.html': `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(name)}</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.jsx"></script>
  </body>
</html>
`,
    'src/main.jsx': `import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, MemoryRouter } from 'react-router-dom';
import App from './App.jsx';
import './index.css';

// The builder's preview can't change the address bar, so it uses an in-memory router
const Router = window.__PREVIEW__ ? MemoryRouter : BrowserRouter;

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <Router>
      <App />
    </Router>
  </StrictMode>,
);
`,
    'src/index.css': `@import "tailwindcss";
`,
    'src/App.jsx': `export default function App() {
  return (
    <main className="min-h-screen grid place-items-center bg-stone-50 text-stone-900">
      <p className="text-lg">Your site is being built…</p>
    </main>
  );
}
`,
    'README.md': `# ${name}

Built with Geekie by RemoteGeeks. This is a standard React + Vite + Tailwind project: it's yours, and it runs anywhere.

\`\`\`bash
npm install
npm run dev     # work on it locally
npm run build   # production files in dist/
\`\`\`
`,
  };
}

export const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
