import type { Plugin } from 'esbuild';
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

export async function buildProblems(files: Files): Promise<string[]> {
  if (!files['src/main.jsx']) return ['src/main.jsx is missing.'];
  if (!files['src/App.jsx']) return ['src/App.jsx is missing.'];
  const deps = new Set(dependencies(files));
  const plugin: Plugin = {
    name: 'project',
    setup(b) {
      b.onResolve({ filter: /.*/ }, (args) => {
        const spec = args.path;
        if (args.kind === 'entry-point') return { path: spec, namespace: 'p' };
        if (spec.startsWith('.') || spec.startsWith('/')) {
          const dir = args.importer.includes('/') ? args.importer.slice(0, args.importer.lastIndexOf('/')) : '';
          const base = spec.startsWith('/') ? spec.slice(1) : join(dir, spec);
          const hit = EXT.map((e) => base + e).find((p) => p in files);
          if (!hit) return { errors: [{ text: `Can't find "${spec}" (imported from ${args.importer})` }] };
          return { path: hit, namespace: 'p' };
        }
        if (/^https?:/.test(spec) || REACT.test(spec)) return { path: spec, external: true };
        const name = spec.startsWith('@') ? spec.split('/').slice(0, 2).join('/') : spec.split('/')[0];
        if (!deps.has(name)) return { errors: [{ text: `The package "${name}" isn't installed (imported from ${args.importer}). Use add_package or remove the import.` }] };
        return { path: spec, external: true };
      });
      b.onLoad({ filter: /.*/, namespace: 'p' }, (args) => {
        const text = files[args.path] ?? '';
        if (args.path.endsWith('.css')) return { contents: '', loader: 'js' };
        if (args.path.endsWith('.json')) return { contents: text, loader: 'json' };
        if (args.path.endsWith('.svg')) return { contents: `export default ${JSON.stringify('data:image/svg+xml,')}`, loader: 'js' };
        const loader = args.path.endsWith('.tsx') ? 'tsx' : args.path.endsWith('.ts') ? 'ts' : 'jsx';
        return { contents: text, loader };
      });
    },
  };
  const esbuild = await import('esbuild');
  try {
    const out = await esbuild.build({ entryPoints: ['src/main.jsx'], bundle: true, write: false, format: 'esm', jsx: 'automatic', target: 'es2022', plugins: [plugin], logLevel: 'silent' });
    return out.errors.map((e) => e.text).slice(0, MAX_PROBLEMS);
  } catch (err) {
    const errors = (err as { errors?: { text: string; location?: { file: string; line: number; column: number; lineText?: string } | null }[] }).errors;
    if (!errors?.length) throw err; // esbuild itself broke: not the project's fault
    return errors.slice(0, MAX_PROBLEMS).map((e) => (e.location ? `${e.location.file.replace(/^p:/, '')}:${e.location.line}:${e.location.column}  ${e.text}${e.location.lineText ? `\n    ${e.location.lineText.trim().slice(0, 160)}` : ''}` : e.text));
  }
}
