import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detectFramework, parseEnvExample } from '../../lib/launchpad/detect';
import { MOCK_REPOS } from '../../lib/launchpad/github/mock-repos';

const filesOf = (name: string) => {
  const repo = MOCK_REPOS.find((r) => r.fullName === name)!;
  return { has: (p: string) => p in repo.files, read: (p: string) => repo.files[p] ?? null };
};

test('Next.js: framework, npm, commands and port detected', () => {
  const d = detectFramework(filesOf('kitefield/store'));
  assert.equal(d.framework, 'nextjs');
  assert.equal(d.packageManager, 'npm');
  assert.equal(d.installCommand, 'npm ci');
  assert.equal(d.buildCommand, 'npm run build');
  assert.equal(d.startCommand, 'npm run start');
  assert.equal(d.port, 3000);
  assert.equal(d.origin.port, 'detected');
  assert.equal(d.runtimeVersion, 'Node 20');
  assert.deepEqual(d.env.map((e) => [e.key, e.required]), [['NEXT_PUBLIC_SITE_NAME', false], ['STRIPE_SECRET_KEY', true]]);
});

test('Express: pnpm and the port from PORT || 8080', () => {
  const d = detectFramework(filesOf('kitefield/express-api'));
  assert.equal(d.framework, 'express');
  assert.equal(d.packageManager, 'pnpm');
  assert.equal(d.port, 8080);
  assert.equal(d.origin.port, 'detected');
  assert.equal(d.startCommand, 'pnpm start');
});

test('Flask: Procfile start command detected, port assumed', () => {
  const d = detectFramework(filesOf('kitefield/flask-dashboard'));
  assert.equal(d.framework, 'flask');
  assert.equal(d.startCommand, 'python app.py');
  assert.equal(d.origin.startCommand, 'detected');
  assert.equal(d.port, 8000);
  assert.equal(d.origin.port, 'assumed');
  assert.equal(d.runtimeVersion, 'Python 3.12');
});

test('Vite: static build with dist and yarn', () => {
  const d = detectFramework(filesOf('kitefield/marketing-site'));
  assert.equal(d.buildPack, 'static');
  assert.equal(d.publishDirectory, 'dist');
  assert.equal(d.packageManager, 'yarn');
});

test('Laravel: PHP version and APP_KEY note', () => {
  const d = detectFramework(filesOf('kitefield/laravel-shop'));
  assert.equal(d.framework, 'laravel');
  assert.equal(d.runtimeVersion, 'PHP 8.3');
  assert.ok(d.notes.some((n) => n.includes('APP_KEY')));
  assert.ok(d.env.find((e) => e.key === 'APP_KEY')?.required);
});

test('Dockerfile wins and EXPOSE gives the port', () => {
  const d = detectFramework(filesOf('kitefield/worker'));
  assert.equal(d.buildPack, 'dockerfile');
  assert.equal(d.port, 9000);
});

test('Unknown project says so', () => {
  const d = detectFramework({ has: () => false, read: () => null });
  assert.equal(d.framework, 'unknown');
  assert.ok(d.notes.length > 0);
});

test('.env parsing: comments, quotes, export, duplicates', () => {
  const env = parseEnvExample('# c\nexport A=1\nB="two"\nC=\nA=again\nnot a line\n');
  assert.deepEqual(env, [{ key: 'A', example: '1', required: false }, { key: 'B', example: 'two', required: false }, { key: 'C', example: '', required: true }]);
});
