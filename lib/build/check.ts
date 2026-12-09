import type { Plugin } from 'esbuild';
import { hasBackend } from './backend';
import { dependencies } from './files';
import type { Files } from './template';

/**
 * Builds the project on our server the same way the preview does (esbuild, packages left out), before a version is
 * saved. Catches what would show the customer an error screen or fail at Go live: syntax errors, imports of files that
 * don't exist, packages that aren't installed, a missing entry file. Returns the problems, empty when it builds.
 *
 * Needs no network and writes nothing: the files stay in memory.
 */

const EXT = ['', '.jsx', '.js', '.tsx', '.ts', '/index.jsx', '/index.js'];
const REACT = /^(react|react-dom)(\/|$)/;
const MAX_PROBLEMS = 12;

function join(dir: string, rel: string) {
  const parts = dir ? dir.split('/') : [];
  for (const p of rel.split('/')) {
    if (p === '' || p === '.') continue;
    if (p === '..') parts.pop();
    else parts.push(p);
  }
  return parts.join('/');
}

/** esbuild's errors as short lines for the model: file:line:column, the message and the line itself. */
function problemsOf(err: unknown): string[] {
  const errors = (err as { errors?: { text: string; location?: { file: string; line: number; column: number; lineText?: string } | null }[] }).errors;
  if (!errors?.length) throw err; // esbuild itself broke: not the project's fault
  return errors.slice(0, MAX_PROBLEMS).map((e) => (e.location ? `${e.location.file.replace(/^p:/, '')}:${e.location.line}:${e.location.column}  ${e.text}${e.location.lineText ? `\n    ${e.location.lineText.trim().slice(0, 160)}` : ''}` : e.text));
}

/**
 * side 'pages': the browser code from src/main.jsx. side 'server': the API from server/app.js, which Node runs as
 * written: plain JavaScript (no JSX), imports with their file extension, and no node: modules (the preview runs the
 * same code in the browser; only the locked driver uses Node's SQLite).
 */
function projectPlugin(files: Files, deps: Set<string>, side: 'pages' | 'server'): Plugin {
  return {
    name: 'project',
    setup(b) {
      b.onResolve({ filter: /.*/ }, (args) => {
        const spec = args.path;
        if (args.kind === 'entry-point') return { path: spec, namespace: 'p' };
        if (spec.startsWith('.') || spec.startsWith('/')) {
          const dir = args.importer.includes('/') ? args.importer.slice(0, args.importer.lastIndexOf('/')) : '';
          const base = spec.startsWith('/') ? spec.slice(1) : join(dir, spec);
          const hit = side === 'server' ? (base in files ? base : undefined) : EXT.map((e) => base + e).find((p) => p in files);
          if (!hit) return { errors: [{ text: side === 'server' && EXT.some((e) => e && base + e in files) ? `Server imports need the file extension: "${spec}.js" (imported from ${args.importer})` : `Can't find "${spec}" (imported from ${args.importer})` }] };
          if (side === 'pages' && hit.startsWith('server/')) return { errors: [{ text: `Pages can't import server code (${hit}, imported from ${args.importer}). Call the API with api() from src/lib/api.js.` }] };
          if (side === 'server' && !hit.startsWith('server/')) return { errors: [{ text: `Server code can only import files in server/ (${hit}, imported from ${args.importer}).` }] };
          return { path: hit, namespace: 'p' };
        }
        if (/^https?:/.test(spec) || (side === 'pages' && REACT.test(spec))) return { path: spec, external: true };
        if (side === 'server' && /^node:/.test(spec)) {
          if (args.importer === 'server/driver.js') return { path: spec, external: true };
          return { errors: [{ text: `Server code can't use Node modules (${spec}, imported from ${args.importer}). Use db from ./db.js and standard web APIs (fetch, crypto).` }] };
        }
        const name = spec.startsWith('@') ? spec.split('/').slice(0, 2).join('/') : spec.split('/')[0];
        if (!deps.has(name)) return { errors: [{ text: `The package "${name}" isn't installed (imported from ${args.importer}). Use add_package or remove the import.` }] };
        return { path: spec, external: true };
      });
      b.onLoad({ filter: /.*/, namespace: 'p' }, (args) => {
        const text = files[args.path] ?? '';
        if (args.path.endsWith('.css')) return { contents: '', loader: 'js' };
        if (args.path.endsWith('.json')) return { contents: text, loader: 'json' };
        if (args.path.endsWith('.svg')) return { contents: `export default ${JSON.stringify('data:image/svg+xml,')}`, loader: 'js' };
        if (side === 'server') return { contents: text, loader: 'js' };
        const loader = args.path.endsWith('.tsx') ? 'tsx' : args.path.endsWith('.ts') ? 'ts' : 'jsx';
        return { contents: text, loader };
      });
    },
  };
}

export async function buildProblems(files: Files): Promise<string[]> {
  if (!files['src/main.jsx']) return ['src/main.jsx is missing.'];
  if (!files['src/App.jsx']) return ['src/App.jsx is missing.'];
  const deps = new Set(dependencies(files));
  const esbuild = await import('esbuild');
  const sides: { side: 'pages' | 'server'; entry: string }[] = [{ side: 'pages', entry: 'src/main.jsx' }];
  if (hasBackend(files)) {
    if (!files['server/routes.js']) return ['server/routes.js is missing.'];
    sides.push({ side: 'server', entry: 'server/app.js' });
  }
  const problems: string[] = [];
  for (const { side, entry } of sides) {
    try {
      const out = await esbuild.build({ entryPoints: [entry], bundle: true, write: false, format: 'esm', jsx: 'automatic', target: 'es2022', platform: side === 'server' ? 'neutral' : 'browser', plugins: [projectPlugin(files, deps, side)], logLevel: 'silent' });
      problems.push(...out.errors.map((e) => e.text));
    } catch (err) {
      problems.push(...problemsOf(err));
    }
  }
  return problems.slice(0, MAX_PROBLEMS);
}
