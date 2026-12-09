/**
 * Database and sign-in for Build projects (lib/build/backend.ts): added only on plans with a database, locked where it
 * must be, checked before a version is saved, and a Node app when it goes live. A scripted model stands in for Claude.
 */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import type Anthropic from '@anthropic-ai/sdk';
import { buildProblems } from '@/lib/build/check';
import { runBuild, testHooks } from '@/lib/build/agent';
import { NO_USAGE, type Step } from '@/lib/build/model';
import { enableDatabase, writeFile, deleteFile, addPackage, FileError } from '@/lib/build/files';
import { hasBackend } from '@/lib/build/backend';
import { starterFiles } from '@/lib/build/template';
import { detectFramework } from '@/lib/launchpad/detect';
import { dockerfileFor } from '@/lib/launchpad/recipe';

process.env.BUILD_AI = 'claude';
process.env.ANTHROPIC_API_KEY ||= 'test-not-used';
after(() => testHooks.reset());

const NAME = 'Tidy Bookings';
const ROUTES = `import { Hono } from 'hono';
import { db } from './db.js';
import { requireUser } from './auth.js';
const api = new Hono();
api.post('/bookings', requireUser, async (c) => c.json({ booking: await db.collection('bookings').create({ name: 'x' }) }));
export default api;
`;

test('enable_database adds the server, the helpers and a Node package.json; locked files stay locked', async () => {
  const f = enableDatabase(starterFiles(NAME), NAME);
  assert.ok(hasBackend(f));
  for (const p of ['server/index.js', 'server/app.js', 'server/routes.js', 'server/db.js', 'server/driver.js', 'server/auth.js', 'src/lib/api.js', 'src/lib/auth.js']) assert.ok(f[p], p);
  const pkg = JSON.parse(f['package.json']);
  assert.equal(pkg.scripts.start, 'node server/index.js');
  assert.ok(pkg.dependencies.hono && pkg.dependencies['@hono/node-server']);
  assert.match(f['vite.config.js'], /proxy/);
  assert.match(f['README.md'], /Database and sign-in/);
  assert.deepEqual(await buildProblems(f), []);

  assert.throws(() => writeFile(f, 'server/auth.js', 'x'), FileError);
  assert.throws(() => writeFile(f, 'server/db.js', 'x'), FileError);
  assert.throws(() => deleteFile(f, 'server/routes.js'), FileError);
  // Adding a package keeps the server packages; enabling again keeps the AI's routes
  assert.ok(JSON.parse(addPackage(f, 'clsx', NAME)['package.json']).dependencies.hono);
  assert.equal(enableDatabase({ ...f, 'server/routes.js': ROUTES }, NAME)['server/routes.js'], ROUTES);
});

test('server files need the database first', () => {
  assert.throws(() => writeFile(starterFiles(NAME), 'server/routes.js', ROUTES), /enable_database/);
});

test('the check catches server code Node or the preview could not run', async () => {
  const f = enableDatabase(starterFiles(NAME), NAME);
  const problems = async (routes: string) => (await buildProblems({ ...f, 'server/routes.js': routes })).join('\n');
  assert.equal(await problems(ROUTES), '');
  assert.match(await problems(ROUTES.replace("'./db.js'", "'./db'")), /file extension/);
  assert.match(await problems(`import fs from 'node:fs';\n${ROUTES}`), /can't use Node modules/);
  assert.match(await problems(ROUTES.replace("create({ name: 'x' })", 'create(<b/>)')), /routes\.js/);
  assert.match(await problems(`import x from '../src/App.jsx';\n${ROUTES}`), /only import files in server/);
  const page = await buildProblems({ ...f, 'src/App.jsx': `import { db } from '../server/db.js';\nexport default function App() { return <p>{String(db)}</p>; }\n` });
  assert.match(page.join('\n'), /Pages can't import server code/);
});

test('a site with a database deploys as a Node app on port 3000; without, as static files', () => {
  const view = (files: Record<string, string>) => ({ has: (p: string) => p.replace(/^\//, '') in files, read: (p: string) => files[p.replace(/^\//, '')] ?? null });
  const node = detectFramework(view(enableDatabase(starterFiles(NAME), NAME)));
  assert.equal(node.startCommand, 'npm run start');
  assert.equal(node.port, 3000);
  assert.equal(node.runtimeVersion, 'Node 24');
  assert.match(dockerfileFor({ ...node, port: node.port }, 'https://example.com/b.tgz').dockerfile, /FROM node:24-slim/);
  assert.equal(detectFramework(view(starterFiles(NAME))).buildPack, 'static');
});

test('enable_database is only offered on plans with a database, and the AI is shown how to use it', async () => {
  const seen: { tools: string[]; system: string }[] = [];
  let turn = 0;
  testHooks.setStep(async (a) => {
    seen.push({ tools: a.tools.map((t) => t.name), system: a.system });
    turn++;
    const plan = seen.length <= 1 ? [{ name: 'finish', input: { summary: 'Done.' } }]
      : turn === 2 ? [{ name: 'enable_database', input: {} }]
        : turn === 3 ? [{ name: 'write_file', input: { path: 'server/routes.js', content: ROUTES } }, { name: 'finish', input: { summary: 'Bookings are saved.' } }]
          : [{ name: 'finish', input: { summary: 'Done.' } }];
    const calls = plan.map((c, n) => ({ id: `toolu_${turn}_${n}`, ...c }));
    return { content: calls.map((c) => ({ type: 'tool_use', id: c.id, name: c.name, input: c.input })) as unknown as Anthropic.ContentBlock[], text: '', calls, stop: 'tool_use', usage: NO_USAGE, model: 'claude-sonnet-5-5' } as Step;
  });
  const base = { plan: null, history: [], message: 'Let customers book a table', projectName: NAME, firstBuild: false };
  await runBuild({ ...base, files: starterFiles(NAME), database: false });
  assert.ok(!seen[0].tools.includes('enable_database'));
  assert.doesNotMatch(seen[0].system, /<database>/);

  const r = await runBuild({ ...base, files: starterFiles(NAME), database: true });
  assert.ok(seen[1].tools.includes('enable_database'));
  assert.match(seen[1].system, /<database>/);
  assert.ok(!seen[2].tools.includes('enable_database'), 'not offered again once added');
  assert.ok(r.ok);
  assert.equal(r.files['server/routes.js'], ROUTES);
  assert.ok(hasBackend(r.files));
  testHooks.reset();
});

test('oneAtATime runs calls for the same account one after another', async () => {
  const { oneAtATime } = await import('@/lib/build/live');
  const order: string[] = [];
  const slow = (tag: string, ms: number) => () => new Promise<void>((r) => setTimeout(() => { order.push(tag); r(); }, ms));
  await Promise.all([oneAtATime(1, slow('a', 30)), oneAtATime(1, slow('b', 1)), oneAtATime(2, slow('c', 5))]);
  assert.deepEqual(order, ['c', 'a', 'b']);
  await assert.rejects(oneAtATime(1, async () => { throw new Error('x'); }));
  assert.equal(await oneAtATime(1, async () => 'next still runs'), 'next still runs');
});
