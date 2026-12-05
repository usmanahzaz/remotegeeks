import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TEMPLATES, WORDPRESS_GUARD, WORDPRESS_INSTALL, WORDPRESS_LOGIN, findTemplate, ownerUsername, templateBlocker } from '../../lib/launchpad/templates';
import { cleanFiles, filesView } from '../../lib/launchpad/bundle';
import { detectFramework } from '../../lib/launchpad/detect';
import { dockerfileFor, uploadSupport } from '../../lib/launchpad/recipe';

const room = { maxApps: 1, apps: 0, memoryMb: 1024, maxDatabases: 1, databases: 0 };

test('the catalogue: unique slugs, nothing mentions the engine', () => {
  assert.equal(new Set(TEMPLATES.map((t) => t.slug)).size, TEMPLATES.length);
  for (const t of TEMPLATES) {
    assert.match(t.slug, /^[a-z0-9-]{2,40}$/);
    const text = JSON.stringify(t) + (t.kind === 'starter' ? JSON.stringify(t.files()) : '');
    assert.ok(!/coolify/i.test(text), `${t.slug} mentions the engine`);
  }
  assert.equal(findTemplate('nope'), null);
});

test('every starter is recognised and buildable the way uploads are built', () => {
  const expect: Record<string, { pack: string; port: number }> = { 'landing-page': { pack: 'static', port: 80 }, 'nextjs-site': { pack: 'nixpacks', port: 3000 }, 'python-api': { pack: 'nixpacks', port: 8000 } };
  for (const t of TEMPLATES) {
    if (t.kind !== 'starter') continue;
    const { files, skipped } = cleanFiles(t.files().map((f) => ({ path: f.path, data: Buffer.from(f.content) })));
    assert.equal(files.length, t.files().length, `${t.slug}: a file was left out`);
    assert.deepEqual(skipped, { secrets: [], unsafe: 0, junk: 0 });
    const d = detectFramework(filesView(files));
    assert.equal(uploadSupport(d), null, `${t.slug} must be deployable`);
    assert.equal(d.buildPack, expect[t.slug].pack, t.slug);
    const r = dockerfileFor({ ...d }, 'https://example.com/b.tgz');
    assert.equal(r.port, expect[t.slug].port, t.slug);
    assert.ok(d.env.every((e) => !e.required), `${t.slug} must not need variables: one click has nowhere to ask`);
  }
  assert.ok(Object.keys(expect).every((s) => findTemplate(s)?.kind === 'starter'));
});

test('WordPress recipe: official image, site kept in /data, installer locked, engine variables hidden', () => {
  const t = findTemplate('wordpress');
  assert.ok(t && t.kind === 'app');
  const df = t.recipe();
  const lines = df.trim().split('\n');
  assert.equal(lines[0], 'FROM wordpress:6-php8.3-apache');
  assert.ok(lines.every((l) => /^(FROM|RUN|WORKDIR|EXPOSE|ENTRYPOINT|CMD) /.test(l)), 'only the instructions we wrote');
  assert.ok(df.includes('WORKDIR /data') && df.includes('s#/var/www/html#/data#g'));
  const cmd = JSON.parse(lines.at(-1)!.slice(4)) as string[];
  assert.match(cmd[2], /unset "\$v"/);
  assert.match(cmd[2], /exec \/usr\/local\/lib\/launchpad\/start\.sh$/);
  assert.ok(df.includes(Buffer.from(WORDPRESS_GUARD).toString('base64')), 'the setup lock is in the image');
  assert.ok(df.includes(Buffer.from(WORDPRESS_INSTALL).toString('base64')), 'the installer is in the image');
  assert.ok(df.includes(Buffer.from(WORDPRESS_LOGIN).toString('base64')), 'the sign-in helper is in the image');
  const start = lines.find((l) => l.includes('/usr/local/lib/launchpad/start.sh') && l.includes('base64 -d'))!;
  const script = Buffer.from(/echo (\S+) \| base64 -d/.exec(JSON.parse(start.slice(4))[2])![1], 'base64').toString();
  assert.match(script, /exec docker-entrypoint\.sh apache2-foreground\n$/, 'the web server starts as before');
  assert.equal(t.database, 'mysql');
});

test('WordPress variables come from its database; the admin link carries the setup token', () => {
  const t = findTemplate('wordpress');
  assert.ok(t && t.kind === 'app');
  const owner = { user: 'sam', password: 'pw', email: 'sam@example.com', firstName: 'Sam', lastName: 'Lee' };
  const env = Object.fromEntries(t.env({ db: { engine: 'mysql', host: 'db1', port: 3306, user: 'mysql', password: 'p w', database: 'default', url: '', internalUrl: '' }, setupToken: 'tok/1', owner, siteUrl: 'https://wp-1.example.com', title: 'My site', loginKey: 'k' }).map((v) => [v.key, v.value]));
  assert.deepEqual(env, {
    WORDPRESS_DB_HOST: 'db1:3306', WORDPRESS_DB_USER: 'mysql', WORDPRESS_DB_PASSWORD: 'p w', WORDPRESS_DB_NAME: 'default', LAUNCHPAD_SETUP_TOKEN: 'tok/1',
    WP_ADMIN_USER: 'sam', WP_ADMIN_PASSWORD: 'pw', WP_ADMIN_EMAIL: 'sam@example.com', WP_SITE_URL: 'https://wp-1.example.com', WP_SITE_TITLE: 'My site', LAUNCHPAD_LOGIN_KEY: 'k',
  });
  assert.equal(t.admin.path('tok/1'), '/wp-admin/?lp_setup=tok%2F1');
  assert.ok(t.account && t.account.loginPath('a.b_c-d.e') === '/?lp_login=a.b_c-d.e');
  assert.equal((env as Record<string, string>)[t.account.userKey], 'sam');
});

test('owner username: from the email, never "admin"', () => {
  assert.equal(ownerUsername('Sam.Smith+x@example.com'), 'sam.smithx');
  assert.equal(ownerUsername('admin@example.com'), 'owner');
  assert.equal(ownerUsername('jo@example.com'), 'owner');
  assert.equal(ownerUsername('__@example.com'), 'owner');
});

test('sign-in helper: signed, short-lived, single use, no engine names', () => {
  assert.match(WORDPRESS_LOGIN, /hash_hmac\('sha256'/);
  assert.match(WORDPRESS_LOGIN, /hash_equals\(/);
  assert.match(WORDPRESS_LOGIN, /add_option\('_lp_login_'/);
  assert.match(WORDPRESS_LOGIN, /\(int\) \$exp < time\(\)/);
  assert.ok(!/coolify/i.test(WORDPRESS_LOGIN + WORDPRESS_INSTALL));
});

test('setup lock: closes the installer, compares in constant time, sets a secure cookie', () => {
  assert.match(WORDPRESS_GUARD, /install\|setup-config/);
  assert.equal(WORDPRESS_GUARD.match(/hash_equals/g)?.length, 2);
  assert.match(WORDPRESS_GUARD, /'secure' => true, 'httponly' => true/);
  assert.ok(!/remotegeeks\.(com|online)/i.test(WORDPRESS_GUARD) && !/coolify/i.test(WORDPRESS_GUARD));
});

test('what stops a one-click deploy, in plain words', () => {
  const wp = findTemplate('wordpress')!;
  const page = findTemplate('landing-page')!;
  assert.equal(templateBlocker(wp, room), null);
  assert.match(templateBlocker(wp, { ...room, apps: 1 })!, /allows 1 app, and it is in use/);
  assert.match(templateBlocker(wp, { ...room, databases: 1 })!, /needs a database, and your plan’s one database is in use/);
  assert.match(templateBlocker(wp, { ...room, maxDatabases: 0 })!, /doesn’t include/);
  assert.match(templateBlocker(wp, { ...room, memoryMb: 512 })!, /bigger plan/);
  assert.equal(templateBlocker(page, { ...room, memoryMb: 512, databases: 1 }), null, 'a starter needs no database');
  assert.match(templateBlocker(page, { ...room, maxApps: 0 })!, /Choose a plan/);
});
