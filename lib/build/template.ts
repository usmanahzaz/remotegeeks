/**
 * The fixed starting point of every Build project. One stack (React + Vite + Tailwind) so the AI is reliable and
 * every project deploys the same way: Launchpad builds it with `npm install && npm run build` and serves dist/.
 * Plain, standard code with no RemoteGeeks parts, so the customer can take it anywhere.
 *
 * Routing: src/main.jsx picks the router. In the builder's preview (a sandboxed frame that can't change its address)
 * it uses an in-memory router; everywhere else the normal browser router.
 */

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

const DEV_PACKAGES: Record<string, string> = {
  vite: '7.1.10',
  '@vitejs/plugin-react': '5.0.4',
  tailwindcss: '4.1.14',
  '@tailwindcss/vite': '4.1.14',
};

export const BASE_DEPENDENCIES = ['react', 'react-dom', 'react-router-dom', 'lucide-react'];

export function packageJson(name: string, deps: string[] = BASE_DEPENDENCIES): string {
  const dependencies = Object.fromEntries([...new Set([...BASE_DEPENDENCIES, ...deps])].filter((d) => PACKAGES[d]).sort().map((d) => [d, `^${PACKAGES[d]}`]));
  return `${JSON.stringify({
    name: slugName(name),
    private: true,
    version: '1.0.0',
    type: 'module',
    scripts: { dev: 'vite', build: 'vite build', preview: 'vite preview' },
    dependencies,
    devDependencies: Object.fromEntries(Object.entries(DEV_PACKAGES).map(([k, v]) => [k, `^${v}`])),
  }, null, 2)}\n`;
}

export const slugName = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50) || 'my-site';

/** Files the AI must not change: the build setup and the router switch. */
export const LOCKED = new Set(['package.json', 'vite.config.js', 'src/main.jsx']);

export function starterFiles(name: string): Files {
  return {
    'package.json': packageJson(name),
    'vite.config.js': `import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
});
`,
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

Built with RemoteGeeks Build. This is a standard React + Vite + Tailwind project: it's yours, and it runs anywhere.

\`\`\`bash
npm install
npm run dev     # work on it locally
npm run build   # production files in dist/
\`\`\`
`,
  };
}

export const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
