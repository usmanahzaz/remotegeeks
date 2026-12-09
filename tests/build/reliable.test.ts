/**
 * Builds that can't reach the customer broken: the server-side build check, the "fix these errors" rounds, and the
 * first build's safety net. A scripted model stands in for Claude, so nothing here calls the AI.
 * Run: npm run test:build
 */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import type Anthropic from '@anthropic-ai/sdk';
import { buildProblems } from '@/lib/build/check';
import { runBuild, testHooks, type RunResult } from '@/lib/build/agent';
import { NO_USAGE, type Step } from '@/lib/build/model';
import { standinPlan } from '@/lib/build/plan';
import { siteFiles, siteFromPlan } from '@/lib/build/standin';
import { starterFiles, packageJson, type Files } from '@/lib/build/template';

// runBuild only takes the Claude path with these set; the hooks below make sure nothing is really called
process.env.BUILD_AI = 'claude';
process.env.ANTHROPIC_API_KEY ||= 'test-not-used';
after(() => testHooks.reset());

const plan = standinPlan('A bakery in Lahore that sells cakes and takes orders for weddings');
const starter = starterFiles(plan.name);
const GOOD_APP = `import { Routes, Route } from 'react-router-dom';\nexport default function App() {\n  return <Routes><Route path="/" element={<h1>Hello</h1>} /></Routes>;\n}\n`;
const BROKEN_APP = `export default function App() {\n  return <div><h1>Hello</div>;\n}\n`;

/** A model that plays the given turns in order and records what it was sent. */
function scripted(turns: { name: string; input: Record<string, unknown> }[][]) {
  const seen: Anthropic.MessageParam[][] = [];
  let i = 0;
  testHooks.setStep(async (a) => {
    seen.push(structuredClone(a.messages));
    const calls = (turns[Math.min(i, turns.length - 1)] ?? []).map((c, n) => ({ id: `toolu_${i}_${n}`, ...c }));
    i++;
    const step: Step = { content: calls.map((c) => ({ type: 'tool_use', id: c.id, name: c.name, input: c.input })) as unknown as Anthropic.ContentBlock[], text: '', calls, stop: 'tool_use', usage: { input: 1000, output: 200, cacheRead: 0, cacheWrite: 0 }, model: 'claude-sonnet-5-5' };
    return step;
  });
  return { seen, count: () => i };
}

const args = (files: Files, firstBuild = false) => ({ files, plan, history: [], message: 'Change the heading', projectName: plan.name, firstBuild });

test('the starter project and the plan-made site both build', async () => {
  assert.deepEqual(await buildProblems(starter), []);
  assert.deepEqual(await buildProblems({ ...starter, ...siteFiles(siteFromPlan(plan)) }), []);
});

test('the check finds syntax errors, missing files and packages that are not installed', async () => {
  const syntax = await buildProblems({ ...starter, 'src/App.jsx': BROKEN_APP });
  assert.equal(syntax.length > 0, true);
  assert.match(syntax[0], /src\/App\.jsx:2/);
  const missing = await buildProblems({ ...starter, 'src/App.jsx': `import Nav from './components/Nav';\nexport default function App() { return <Nav />; }\n` });
  assert.match(missing.join('\n'), /Can't find "\.\/components\/Nav"/);
  const pkg = await buildProblems({ ...starter, 'src/App.jsx': `import { motion } from 'framer-motion';\nexport default function App() { return <motion.div />; }\n` });
  assert.match(pkg.join('\n'), /"framer-motion" isn't installed/);
  const added = { ...starter, 'package.json': packageJson(plan.name, ['framer-motion']), 'src/App.jsx': `import { motion } from 'framer-motion';\nexport default function App() { return <motion.div />; }\n` };
  assert.deepEqual(await buildProblems(added), []);
});

test('a change that breaks the build is sent back to be fixed, then accepted', async () => {
  const m = scripted([
    [{ name: 'write_file', input: { path: 'src/App.jsx', content: BROKEN_APP } }, { name: 'finish', input: { summary: 'Changed the heading.' } }],
    [{ name: 'write_file', input: { path: 'src/App.jsx', content: GOOD_APP } }, { name: 'finish', input: { summary: 'Changed the heading.' } }],
  ]);
  const run = await runBuild(args(starter));
  assert.equal(run.ok, true);
  assert.equal(run.files['src/App.jsx'], GOOD_APP);
  assert.equal(m.count(), 2);
  // The model was told what was wrong, through the finish call's answer
  const second = m.seen[1].at(-1)!.content as Anthropic.ToolResultBlockParam[];
  const finish = second.find((b) => b.type === 'tool_result' && b.is_error)!;
  assert.match(String(finish.content), /doesn't build yet[\s\S]*src\/App\.jsx:2/);
});

test('a change that never builds is thrown away and the site stays as it was', async () => {
  const m = scripted([[{ name: 'write_file', input: { path: 'src/App.jsx', content: BROKEN_APP } }, { name: 'finish', input: { summary: 'Done.' } }]]);
  const run = await runBuild(args(starter));
  assert.equal(run.ok, false);
  assert.equal(run.steps.length, 0);
  assert.equal(run.files, starter);
  assert.match(run.reply, /kept your site as it was/);
  assert.equal(m.count(), 4); // the first try and three repair rounds, then it stops
});

test('first build: the AI service breaking off twice still gives a working site from the plan', async () => {
  let tries = 0;
  testHooks.setRun(async () => { tries++; throw new Error('overloaded'); });
  const run = await runBuild(args(starter, true));
  assert.equal(tries, 2);
  assert.equal(run.ok, true);
  assert.match(run.engine, /^standin-fallback/);
  assert.equal(run.steps.length > 0, true);
  assert.deepEqual(await buildProblems(run.files), []);
  testHooks.reset();
});

test('first build: a site that never builds falls back to the plan-made site, and the cost is still counted', async () => {
  testHooks.setRun(async (a): Promise<RunResult> => ({ ok: false, files: a.files, reply: 'x', steps: [], engine: 'claude-sonnet-5-5', usage: { ...NO_USAGE, output: 5000 }, costMicros: 50_000, problems: ['src/App.jsx:2:1  bad'] }));
  const run = await runBuild(args(starter, true));
  assert.equal(run.ok, true);
  assert.match(run.engine, /^standin-fallback/);
  assert.equal(run.costMicros, 50_000);
  assert.deepEqual(await buildProblems(run.files), []);
  testHooks.reset();
});

test('first build: a refusal is not replaced by a site', async () => {
  testHooks.setRun(async (a): Promise<RunResult> => ({ ok: false, refused: true, files: a.files, reply: 'I can’t help with that.', steps: [], engine: 'claude-sonnet-5-5', usage: NO_USAGE, costMicros: 0 }));
  const run = await runBuild(args(starter, true));
  assert.equal(run.ok, false);
  assert.equal(run.refused, true);
  testHooks.reset();
});

test('the AI is only told to suggest Starter on a plan without a database', async () => {
  const systems: string[] = [];
  testHooks.setStep(async (a) => {
    systems.push(a.system);
    const calls = [{ id: `toolu_s${systems.length}`, name: 'finish', input: { summary: 'Done.' } }];
    return { content: calls.map((c) => ({ type: 'tool_use', ...c })) as unknown as Anthropic.ContentBlock[], text: '', calls, stop: 'tool_use', usage: NO_USAGE, model: 'claude-sonnet-5-5' } as Step;
  });
  await runBuild({ ...args(starter), database: false });
  await runBuild({ ...args(starter), database: true });
  assert.match(systems[0], /need the Starter plan/);
  assert.doesNotMatch(systems[1], /Starter plan/);
  assert.match(systems[1], /Never suggest upgrading/);
  testHooks.reset();
});
