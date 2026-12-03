import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { zipSync, strToU8 } from 'fflate';
import { BundleError, LIMITS, bundleLinkValid, bundlePath, cleanFiles, filesView, readZip, safePath, tarGz } from '../../lib/launchpad/bundle';
import { RecipeError, dockerfileFor, startLine, uploadSupport } from '../../lib/launchpad/recipe';
import { detectFramework } from '../../lib/launchpad/detect';
import { brandLogLine } from '../../lib/launchpad/provider/coolify';

const f = (p: string, text = 'x') => ({ path: p, data: Buffer.from(text) });
const zip = (files: Record<string, string>) => Buffer.from(zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)]))));
const URL_ = 'https://portal.example.com/api/launchpad/bundles/7?exp=1&sig=abc';

test('paths: nothing may leave the folder', () => {
  for (const ok of ['index.html', 'css/site.css', './a/b.js', 'My Site (v2)/logo@2x.png', 'a\\b\\c.txt']) assert.ok(safePath(ok), ok);
  assert.equal(safePath('a\\b\\c.txt'), 'a/b/c.txt');
  for (const bad of ['../etc/passwd', 'a/../../b', '/etc/passwd', 'C:\\x\\y', 'a/\0b', '', 'a/'.repeat(200) + 'x', 'new\nline.txt', 'a/;rm -rf.txt']) assert.equal(safePath(bad), null, JSON.stringify(bad));
});

test('upload cleaning: wrapper folder removed, junk and secrets left out, limits enforced', () => {
  const r = cleanFiles([f('site/index.html'), f('site/css/a.css'), f('site/node_modules/x/index.js'), f('site/.git/config'), f('site/.DS_Store'), f('site/.env', 'SECRET=1'), f('site/.env.local', 'S=2'), f('site/.env.example', 'API_KEY='), f('site/../../evil')]);
  assert.deepEqual(r.files.map((x) => x.path), ['.env.example', 'css/a.css', 'index.html']);
  assert.deepEqual(r.skipped.secrets.sort(), ['.env', '.env.local']);
  assert.equal(r.skipped.junk, 3);
  assert.equal(r.skipped.unsafe, 1);
  assert.throws(() => cleanFiles([f('node_modules/a.js')]), /no usable files/);
  assert.throws(() => cleanFiles([f('a.txt', 'x'.repeat(50))], { totalBytes: 100, fileBytes: 10, files: 5 }), /larger than/);
  assert.throws(() => cleanFiles([f('a'), f('b'), f('c')], { totalBytes: 100, fileBytes: 10, files: 2 }), /limit is 2/);
  assert.throws(() => cleanFiles([f('a', 'x'.repeat(9)), f('b', 'x'.repeat(9))], { totalBytes: 10, fileBytes: 10, files: 5 }), /add up to/);
  // two top-level things: nothing is stripped
  assert.deepEqual(cleanFiles([f('a/x'), f('b/y')]).files.map((x) => x.path), ['a/x', 'b/y']);
});

test('zip: read through our rules; not-a-zip and oversize refused before unpacking', () => {
  const files = readZip(zip({ 'app/index.html': '<h1>hi</h1>', 'app/node_modules/big.js': 'x'.repeat(1000), '../escape.txt': 'no', 'app/sub/': '' }));
  assert.deepEqual(files.map((x) => x.path).sort(), ['app/index.html']);
  assert.throws(() => readZip(Buffer.from('not a zip at all, really not')), /isn’t a zip/);
  assert.throws(() => readZip(Buffer.alloc(LIMITS.zipBytes + 1)), /larger than 50 MB/);
  assert.ok(new BundleError('x') instanceof Error);
});

test('our archive unpacks with ordinary tar: same files, safe modes, long paths', () => {
  const long = `${'deep-folder-name/'.repeat(8)}component-with-a-long-name.module.css`;
  const files = cleanFiles([f('index.html', '<h1>hello</h1>'), f('assets/app.js', 'console.log(1)'), f(long, 'a{}'), f('empty.txt', '')]).files;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lp-bundle-'));
  fs.writeFileSync(path.join(dir, 'b.tgz'), tarGz(files));
  fs.mkdirSync(path.join(dir, 'out'));
  execFileSync('tar', ['-xzf', path.join(dir, 'b.tgz'), '-C', path.join(dir, 'out')]);
  assert.equal(fs.readFileSync(path.join(dir, 'out/index.html'), 'utf8'), '<h1>hello</h1>');
  assert.equal(fs.readFileSync(path.join(dir, 'out', long), 'utf8'), 'a{}');
  assert.equal(fs.readFileSync(path.join(dir, 'out/empty.txt'), 'utf8'), '');
  assert.equal(fs.statSync(path.join(dir, 'out/assets/app.js')).mode & 0o777, 0o644);
  assert.deepEqual(tarGz(files), tarGz(files), 'same files, same archive');
  fs.rmSync(dir, { recursive: true, force: true });
});

test('download link: only the signed, unexpired link for that bundle', () => {
  const S = 's'.repeat(40);
  const u = new URL(`https://x${bundlePath(S, 7, 1_000, 60_000)}`);
  const [exp, sig] = [u.searchParams.get('exp'), u.searchParams.get('sig')];
  assert.equal(u.pathname, '/api/launchpad/bundles/7');
  assert.equal(bundleLinkValid(S, 7, exp, sig, 2_000), true);
  assert.equal(bundleLinkValid(S, 8, exp, sig, 2_000), false, 'another bundle');
  assert.equal(bundleLinkValid(S, 7, exp, sig, 62_000), false, 'expired');
  assert.equal(bundleLinkValid(S, 7, String(Number(exp) + 1), sig, 2_000), false, 'expiry changed');
  assert.equal(bundleLinkValid('other'.repeat(8), 7, exp, sig, 2_000), false);
  assert.equal(bundleLinkValid(S, 7, null, null, 2_000), false);
});

test('recipes: static site, React build, Node app, Python app', () => {
  const detect = (files: Record<string, string>) => detectFramework(filesView(Object.entries(files).map(([p, t]) => f(p, t))));
  const site = detect({ 'index.html': '<h1>x</h1>' });
  assert.equal(uploadSupport(site), null);
  const s = dockerfileFor({ ...site, port: site.port }, URL_);
  assert.equal(s.port, 80);
  assert.match(s.dockerfile, /^FROM alpine:3\.20 AS files\nADD \["https:\/\/portal\.example\.com\/api\/launchpad\/bundles\/7\?exp=1&sig=abc","\/tmp\/src\.tgz"\]/);
  assert.match(s.dockerfile, /FROM nginx:1\.27-alpine\nCOPY --from=files \["\/app\/","\/usr\/share\/nginx\/html\/"\]/);

  const react = detect({ 'package.json': JSON.stringify({ dependencies: { react: '18', vite: '5' }, scripts: { build: 'vite build' } }) });
  const r = dockerfileFor({ ...react, port: react.port }, URL_);
  assert.match(r.dockerfile, /FROM node:20-slim AS build/);
  assert.match(r.dockerfile, /RUN \["sh","-c","npm install"\]\nRUN \["sh","-c","npm run build"\]/);
  assert.match(r.dockerfile, /COPY --from=build \["\/app\/dist\/"/);
  assert.match(r.dockerfile, /try_files \\\\\$uri \\\\\$uri\/ \/index\.html/);

  const node = detect({ 'package.json': JSON.stringify({ dependencies: { express: '4' }, scripts: { start: 'node server.js' }, engines: { node: '22' } }), 'server.js': 'app.listen(8080)', 'pnpm-lock.yaml': '' });
  const n = dockerfileFor({ ...node, port: node.port }, URL_);
  assert.equal(n.kind, 'node');
  assert.match(n.dockerfile, /^FROM node:22-slim\nRUN \["sh","-c","apt-get update && apt-get install -y --no-install-recommends curl /, 'the health check needs curl, which slim images lack');
  assert.match(n.dockerfile, /corepack enable/);
  assert.match(n.dockerfile, /ENV NODE_ENV=production PORT=8080 HOSTNAME=0\.0\.0\.0\nEXPOSE 8080\nCMD \["sh","-c","export LAUNCHPAD_URL=/);
  assert.ok(n.dockerfile.indexOf('ENV NODE_ENV=production') > n.dockerfile.indexOf('pnpm install'), 'dev dependencies are still there for the build');

  const py = detect({ 'requirements.txt': 'flask\n', 'app.py': '' });
  const p = dockerfileFor({ ...py, port: py.port }, URL_);
  assert.match(p.dockerfile, /^FROM python:3\.12-slim\nRUN \["sh","-c","apt-get update/);
  assert.match(p.dockerfile, /pip install gunicorn/);
  assert.match(p.dockerfile, /gunicorn app:app --bind 0\.0\.0\.0:\$PORT/);
});

test('recipes: a command can never add instructions of its own; unsupported kinds say why', () => {
  const d = dockerfileFor({ runtimeVersion: 'Node 20', installCommand: 'npm ci\nFROM evil\nADD http://evil/x /', startCommand: 'node a.js"]\nRUN ["rm","-rf","/', port: 3000 }, URL_);
  assert.equal(d.dockerfile.split('\n').filter((l) => /^(FROM|ADD)\b/.test(l)).length, 2, d.dockerfile);
  for (const line of d.dockerfile.trim().split('\n')) assert.match(line, /^(FROM|WORKDIR|ADD|RUN|ENV|EXPOSE|CMD|COPY) /);
  assert.match(startLine('node server.js'), /done; exec node server\.js"\]$/);
  assert.match(startLine('npm run migrate && node server.js'), /done; npm run migrate && node server\.js"\]$/);
  assert.throws(() => dockerfileFor({ runtimeVersion: 'Node 20', port: 3000 }, 'not a url'), RecipeError);
  assert.throws(() => dockerfileFor({ buildPack: 'static', publishDirectory: 'dist"] \nRUN x', port: 80 }, URL_), /publish folder/);
  assert.match(uploadSupport({ framework: 'docker', frameworkLabel: 'Docker', buildPack: 'dockerfile', runtimeVersion: null, startCommand: null })!, /only has a Dockerfile/);
  assert.match(uploadSupport({ framework: 'unknown', frameworkLabel: 'Unknown', buildPack: 'nixpacks', runtimeVersion: null, startCommand: null })!, /couldn’t recognise/);
  assert.match(uploadSupport({ framework: 'laravel', frameworkLabel: 'Laravel', buildPack: 'nixpacks', runtimeVersion: 'PHP 8.3', startCommand: null })!, /Laravel apps can’t be uploaded yet/);
  assert.match(uploadSupport({ framework: 'python', frameworkLabel: 'Python', buildPack: 'nixpacks', runtimeVersion: 'Python 3.12', startCommand: null })!, /Procfile/);
});

test('build logs: the signed download link and the engine name never reach the customer', () => {
  const line = brandLogLine('#5 [2/6] ADD ["https://portal.remotegeeks.com/api/launchpad/bundles/42?exp=1796300000000&sig=AbC-_123","/tmp/src.tgz"]');
  assert.ok(!/sig=|exp=|bundles\/42/.test(line), line);
  assert.match(line, /your uploaded files/);
  const cmd = brandLogLine('CMD ["sh","-c","export LAUNCHPAD_URL=\\"$COOLIFY_URL\\" LAUNCHPAD_HOST=\\"$COOLIFY_FQDN\\"; for v in $(env | cut -d= -f1 | grep \\"^COOLIFY_\\"); do unset \\"$v\\"; done; exec node server.js"]');
  assert.ok(!/coolify/i.test(cmd), cmd);
});
