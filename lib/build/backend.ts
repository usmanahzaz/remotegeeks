type Files = Record<string, string>;

/**
 * Database and sign-in for Build projects (Starter and up). The AI adds them with enable_database when a site needs
 * saved data or accounts. Plain, standard code the customer owns, with no RemoteGeeks service inside:
 *
 * - server/index.js   starts the site with Node: the API plus the built pages from dist/ (locked)
 * - server/app.js     the API at /api: sign-in at /api/auth, the app's own endpoints from server/routes.js (locked)
 * - server/routes.js  the app's own endpoints, written by the AI
 * - server/db.js      saved data in collections, a small data layer instead of raw SQL (locked)
 * - server/driver.js  where the data is kept: one SQLite file, Node's built-in SQLite (locked)
 * - server/auth.js    email + password accounts and sessions; the first account is the admin (locked)
 * - server/cookies.js the session cookie (locked)
 * - src/lib/api.js, src/lib/auth.js  calling the API and the signed-in user from the pages (locked)
 *
 * On RemoteGeeks the database file is /data/app.db, the app's saved folder, so it survives updates. The builder's
 * preview runs the same server code in the browser (Hono runs anywhere), with driver.js and cookies.js swapped for
 * the browser versions below, so sign-in and saved data work in the preview too, with the preview's own test data.
 */

export const BACKEND_PACKAGES: Record<string, string> = { hono: '4.13.24', '@hono/node-server': '2.1.11' };

/** Files only the backend set-up writes. */
export const BACKEND_LOCKED = ['server/index.js', 'server/app.js', 'server/db.js', 'server/driver.js', 'server/auth.js', 'server/cookies.js', 'src/lib/api.js', 'src/lib/auth.js'];

export const hasBackend = (files: Files) => 'server/app.js' in files;

const INDEX = `/**
 * Starts the site: the API (server/app.js) and the built pages from dist/.
 * Run \`npm run build\` once, then \`npm start\`. The port is PORT (3000 if not set).
 */
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono } from 'hono';
import app from './app.js';

const server = new Hono();
server.route('/', app);
server.use('*', serveStatic({ root: './dist' }));
// Every other address is a page of the app: the browser router shows it
server.get('*', serveStatic({ path: './dist/index.html' }));

const port = Number(process.env.PORT || 3000);
serve({ fetch: server.fetch, port, hostname: '0.0.0.0' }, () => console.log(\`Running on port \${port}\`));
`;

const APP = `import { Hono } from 'hono';
import auth from './auth.js';
import routes from './routes.js';

/** The API, at /api. Sign-in is at /api/auth; the app's own endpoints are in server/routes.js. */
const app = new Hono();
app.route('/api/auth', auth);
app.route('/api', routes);
app.all('/api/*', (c) => c.json({ error: 'Not found.' }, 404));
app.onError((err, c) => {
  console.error(err);
  return c.json({ error: 'Something went wrong. Please try again.' }, 500);
});

export default app;
`;

const ROUTES = `import { Hono } from 'hono';
import { db } from './db.js';
import { requireUser, requireAdmin } from './auth.js';

/**
 * The app's own API endpoints, at /api. For example:
 *   api.get('/notes', requireUser, async (c) => c.json({ notes: await db.collection('notes').list({ where: { owner: c.get('user').id } }) }));
 */
const api = new Hono();

api.get('/health', (c) => c.json({ ok: true }));

export default api;
`;

const DB = `/**
 * The app's saved data, in collections (like tables). In server/routes.js:
 *
 *   const bookings = db.collection('bookings');
 *   const booking = await bookings.create({ name: 'Sam', date: '2026-01-31' }); // { id, name, date, createdAt, updatedAt }
 *   await bookings.list({ where: { date: '2026-01-31' }, sort: '-createdAt', limit: 20 });
 *   await bookings.get(id);  await bookings.findOne({ name: 'Sam' });  await bookings.count({ date: '2026-01-31' });
 *   await bookings.update(id, { name: 'Sam B' });  await bookings.remove(id);
 *
 * where: { field: value } matches exactly; { field: { gt, gte, lt, lte, ne, in, contains } } compares.
 * Records are plain objects (text, numbers, true/false, lists, nested objects).
 */
import * as store from './driver.js';

const NAME = /^[a-z][a-z0-9_]{0,40}$/i;

function test(value, op, want) {
  switch (op) {
    case 'eq': return value === want;
    case 'ne': return value !== want;
    case 'gt': return value > want;
    case 'gte': return value >= want;
    case 'lt': return value < want;
    case 'lte': return value <= want;
    case 'in': return Array.isArray(want) && want.includes(value);
    case 'contains': return String(value ?? '').toLowerCase().includes(String(want ?? '').toLowerCase());
    default: throw new Error(\`Unknown filter "\${op}"\`);
  }
}

const matches = (record, where = {}) =>
  Object.entries(where).every(([key, want]) =>
    want !== null && typeof want === 'object' && !Array.isArray(want)
      ? Object.entries(want).every(([op, x]) => test(record[key], op, x))
      : record[key] === want);

function sorter(sort) {
  const desc = sort.startsWith('-');
  const key = desc ? sort.slice(1) : sort;
  return (a, b) => {
    const x = a[key] ?? '';
    const y = b[key] ?? '';
    return x === y ? 0 : (x < y ? -1 : 1) * (desc ? -1 : 1);
  };
}

function fields(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('A record must be an object.');
  const { id, createdAt, updatedAt, ...rest } = data;
  return rest;
}

/** Any collection, including the private ones sign-in uses (_users, _sessions). Use db.collection in routes. */
export function collectionOf(name) {
  return {
    async list({ where, sort = '-createdAt', limit = 100, offset = 0 } = {}) {
      return store.all(name).filter((r) => matches(r, where)).sort(sorter(sort)).slice(offset, offset + Math.min(limit, 1000));
    },
    async count(where) {
      return store.all(name).filter((r) => matches(r, where)).length;
    },
    async get(id) {
      return store.get(name, String(id));
    },
    async findOne(where) {
      return store.all(name).find((r) => matches(r, where)) ?? null;
    },
    async create(data) {
      const now = new Date().toISOString();
      const record = { ...fields(data), id: crypto.randomUUID(), createdAt: now, updatedAt: now };
      store.put(name, record);
      return record;
    },
    async update(id, changes) {
      const current = store.get(name, String(id));
      if (!current) return null;
      const record = { ...current, ...fields(changes), id: current.id, createdAt: current.createdAt, updatedAt: new Date().toISOString() };
      store.put(name, record);
      return record;
    },
    async remove(id) {
      return store.remove(name, String(id));
    },
  };
}

export const db = {
  collection(name) {
    if (!NAME.test(name)) throw new Error(\`"\${name}" isn't a valid collection name: letters, numbers and _, starting with a letter.\`);
    return collectionOf(name);
  },
};
`;

const DRIVER = `/**
 * Where the data is kept: one SQLite file, using Node's built-in SQLite (Node 24, no extra packages).
 * On RemoteGeeks it is /data/app.db, which is kept between updates. Elsewhere ./data/app.db, or set DATA_DIR.
 * Each record is a row: its collection, its id and its fields as JSON.
 */
import { DatabaseSync } from 'node:sqlite';
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.env.DATA_DIR || (existsSync('/data') ? '/data' : join(process.cwd(), 'data'));
mkdirSync(dir, { recursive: true });
const sqlite = new DatabaseSync(join(dir, 'app.db'));
sqlite.exec(\`
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS records (
    collection TEXT NOT NULL,
    id TEXT NOT NULL,
    data TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (collection, id)
  );
\`);

const query = {
  all: sqlite.prepare('SELECT * FROM records WHERE collection = ? ORDER BY created_at'),
  get: sqlite.prepare('SELECT * FROM records WHERE collection = ? AND id = ?'),
  put: sqlite.prepare(\`INSERT INTO records (collection, id, data, created_at, updated_at) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT (collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at\`),
  remove: sqlite.prepare('DELETE FROM records WHERE collection = ? AND id = ?'),
};

const record = (row) => (row ? { ...JSON.parse(row.data), id: row.id, createdAt: row.created_at, updatedAt: row.updated_at } : null);

export const all = (collection) => query.all.all(collection).map(record);
export const get = (collection, id) => record(query.get.get(collection, id));
export function put(collection, { id, createdAt, updatedAt, ...data }) {
  query.put.run(collection, id, JSON.stringify(data), createdAt, updatedAt);
}
export const remove = (collection, id) => query.remove.run(collection, id).changes > 0;
`;

const COOKIES = `// The sign-in cookie. (The builder's preview swaps this file for one that works inside the browser.)
export { getCookie, setCookie, deleteCookie } from 'hono/cookie';
`;

const AUTH = `/**
 * Accounts for the site's own users: email and password (hashed with PBKDF2), kept in the database.
 * The first account created is the admin (the site owner). Sessions last 30 days.
 *
 * In server/routes.js:  api.get('/my-bookings', requireUser, async (c) => { const user = c.get('user'); ... })
 *                       api.delete('/bookings/:id', requireAdmin, async (c) => { ... })
 * In the pages:         const { user, signUp, logIn, logOut } = useAuth()  (src/lib/auth.js)
 */
import { Hono } from 'hono';
import { collectionOf } from './db.js';
import { getCookie, setCookie, deleteCookie } from './cookies.js';

const users = collectionOf('_users');
const sessions = collectionOf('_sessions');
const COOKIE = 'session';
const DAYS = 30;
const ITERATIONS = 210000;
const EMAIL = /^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/;

const text = new TextEncoder();
const b64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\\+/g, '-').replace(/\\//g, '_').replace(/=+$/, '');
const random = (n) => b64(crypto.getRandomValues(new Uint8Array(n)));
const sha256 = async (s) => b64(await crypto.subtle.digest('SHA-256', text.encode(s)));

async function pbkdf2(password, salt, iterations) {
  const key = await crypto.subtle.importKey('raw', text.encode(password), 'PBKDF2', false, ['deriveBits']);
  return b64(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: text.encode(salt), iterations }, key, 256));
}

async function hashPassword(password) {
  const salt = random(16);
  return \`pbkdf2$\${ITERATIONS}$\${salt}$\${await pbkdf2(password, salt, ITERATIONS)}\`;
}

async function passwordMatches(password, stored) {
  const [, iterations, salt, hash] = String(stored ?? '').split('$');
  if (!hash) return false;
  const got = await pbkdf2(password, salt, Number(iterations));
  let diff = got.length ^ hash.length;
  for (let i = 0; i < Math.min(got.length, hash.length); i++) diff |= got.charCodeAt(i) ^ hash.charCodeAt(i);
  return diff === 0;
}

const publicUser = (u) => (u ? { id: u.id, email: u.email, name: u.name ?? '', role: u.role } : null);

// Slows down password guessing: at most 10 failed sign-ins per email in 15 minutes
const failures = new Map();
const blocked = (email) => { const f = failures.get(email); return !!f && f.until > Date.now() && f.count >= 10; };
function failed(email) {
  const f = failures.get(email);
  const fresh = !f || f.until < Date.now();
  failures.set(email, { count: fresh ? 1 : f.count + 1, until: fresh ? Date.now() + 15 * 60000 : f.until });
}

async function startSession(c, user) {
  const token = random(32);
  await sessions.create({ hash: await sha256(token), userId: user.id, expiresAt: new Date(Date.now() + DAYS * 864e5).toISOString() });
  const https = new URL(c.req.url).protocol === 'https:' || c.req.header('x-forwarded-proto') === 'https';
  setCookie(c, COOKIE, token, { path: '/', httpOnly: true, sameSite: 'Lax', secure: https, maxAge: DAYS * 86400 });
}

async function sessionOf(c) {
  const token = getCookie(c, COOKIE);
  if (!token) return null;
  const session = await sessions.findOne({ hash: await sha256(token) });
  return session && session.expiresAt > new Date().toISOString() ? session : null;
}

/** The signed-in user ({ id, email, name, role }), or null. */
export async function currentUser(c) {
  const session = await sessionOf(c);
  return session ? publicUser(await users.get(session.userId)) : null;
}

/** Route guard: only signed-in users. The user is then c.get('user'). */
export async function requireUser(c, next) {
  const user = await currentUser(c);
  if (!user) return c.json({ error: 'Please sign in first.' }, 401);
  c.set('user', user);
  await next();
}

/** Route guard: only the admin (the site owner). */
export async function requireAdmin(c, next) {
  const user = await currentUser(c);
  if (!user) return c.json({ error: 'Please sign in first.' }, 401);
  if (user.role !== 'admin') return c.json({ error: 'Only the admin can do that.' }, 403);
  c.set('user', user);
  await next();
}

const auth = new Hono();

auth.post('/signup', async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const email = String(body.email ?? '').trim().toLowerCase();
  const password = String(body.password ?? '');
  const name = String(body.name ?? '').trim().slice(0, 100);
  if (!EMAIL.test(email)) return c.json({ error: 'Enter a valid email address.' }, 400);
  if (password.length < 8) return c.json({ error: 'Use a password of at least 8 characters.' }, 400);
  if (await users.findOne({ email })) return c.json({ error: 'There is already an account with this email. Sign in instead.' }, 409);
  const role = (await users.count()) === 0 ? 'admin' : 'member';
  const user = await users.create({ email, name, role, password: await hashPassword(password) });
  await startSession(c, user);
  return c.json({ user: publicUser(user) });
});

auth.post('/login', async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const email = String(body.email ?? '').trim().toLowerCase();
  if (blocked(email)) return c.json({ error: 'Too many tries. Wait 15 minutes and try again.' }, 429);
  const user = await users.findOne({ email });
  if (!user || !(await passwordMatches(String(body.password ?? ''), user.password))) {
    failed(email);
    return c.json({ error: 'That email and password don’t match.' }, 401);
  }
  failures.delete(email);
  await startSession(c, user);
  return c.json({ user: publicUser(user) });
});

auth.post('/logout', async (c) => {
  const session = await sessionOf(c);
  if (session) await sessions.remove(session.id);
  deleteCookie(c, COOKIE, { path: '/' });
  return c.json({ ok: true });
});

auth.get('/me', async (c) => c.json({ user: await currentUser(c) }));

export default auth;
`;

const API_JS = `/**
 * Calls the app's API (server/routes.js). Throws an Error with the server's message when it fails.
 *   const { bookings } = await api('/bookings');
 *   await api('/bookings', { method: 'POST', body: { name, date } });
 */
export async function api(path, { method = 'GET', body } = {}) {
  const res = await fetch(\`/api\${path}\`, {
    method,
    credentials: 'same-origin',
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || \`Something went wrong (\${res.status}).\`);
  return data;
}
`;

const AUTH_JS = `import { useEffect, useSyncExternalStore } from 'react';
import { api } from './api.js';

/**
 * The signed-in user, on any page:
 *   const { user, loading, signUp, logIn, logOut } = useAuth();
 * user is null when nobody is signed in, else { id, email, name, role }; role is 'admin' for the site owner.
 * signUp({ email, password, name }), logIn({ email, password }) and logOut() throw an Error with a message to show.
 */
let state = { user: null, loading: true };
const listeners = new Set();
const set = (next) => {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
};
let loaded = false;
function load() {
  if (loaded) return;
  loaded = true;
  api('/auth/me').then((d) => set({ user: d.user, loading: false }), () => set({ user: null, loading: false }));
}
const subscribe = (l) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export async function signUp({ email, password, name }) {
  const d = await api('/auth/signup', { method: 'POST', body: { email, password, name } });
  set({ user: d.user, loading: false });
  return d.user;
}

export async function logIn({ email, password }) {
  const d = await api('/auth/login', { method: 'POST', body: { email, password } });
  set({ user: d.user, loading: false });
  return d.user;
}

export async function logOut() {
  await api('/auth/logout', { method: 'POST' });
  set({ user: null });
}

export function useAuth() {
  useEffect(load, []);
  const s = useSyncExternalStore(subscribe, () => state);
  return { ...s, signUp, logIn, logOut };
}
`;

export const README_BACKEND = `
## Database and sign-in

The site has a small server (\`server/\`) with a database and accounts for its users:

- \`server/routes.js\`: the app's API endpoints, at \`/api\`
- \`server/db.js\`: saved data in collections; \`server/driver.js\` keeps it in one SQLite file (Node's built-in SQLite)
- \`server/auth.js\`: sign-up, sign-in and sessions; the first account is the admin

It needs Node 24 or newer.

\`\`\`bash
npm install
npm run build && npm start   # the whole site on http://localhost:3000
\`\`\`

While working on it, run \`npm run server\` and \`npm run dev\` side by side (the pages call the server through Vite).
The data is in \`data/app.db\` (or the folder in DATA_DIR). Keep a copy of that file: it is your database.
`;

/** The browser versions the preview swaps in for server/driver.js and server/cookies.js (data per project, in the browser). */
export const PREVIEW_SWAPS: Files = {
  'server/driver.js': `const KEY = 'rg-preview-data:' + (globalThis.__RG_PROJECT__ || 'project');
let data = {};
try { data = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch {} };
const copy = (r) => (r ? JSON.parse(JSON.stringify(r)) : null);
export const all = (c) => Object.values(data[c] || {}).sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1)).map(copy);
export const get = (c, id) => copy((data[c] || {})[id]);
export function put(c, r) { (data[c] ||= {})[r.id] = copy(r); save(); }
export function remove(c, id) { if (!(data[c] || {})[id]) return false; delete data[c][id]; save(); return true; }
`,
  'server/cookies.js': `const KEY = 'rg-preview-cookies:' + (globalThis.__RG_PROJECT__ || 'project');
let jar = {};
try { jar = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(jar)); } catch {} };
export const getCookie = (c, name) => jar[name];
export function setCookie(c, name, value) { jar[name] = value; save(); }
export function deleteCookie(c, name) { delete jar[name]; save(); }
`,
};

/** The backend files (routes.js only when the project has none yet: it's the AI's to change). */
export function backendFiles(files: Files): Files {
  return {
    'server/index.js': INDEX,
    'server/app.js': APP,
    'server/db.js': DB,
    'server/driver.js': DRIVER,
    'server/auth.js': AUTH,
    'server/cookies.js': COOKIES,
    'src/lib/api.js': API_JS,
    'src/lib/auth.js': AUTH_JS,
    ...(files['server/routes.js'] ? {} : { 'server/routes.js': ROUTES }),
  };
}
