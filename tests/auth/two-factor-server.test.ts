/**
 * The database side of two-step sign-in, against an in-memory stand-in for Payload.
 * Run with `--conditions=react-server` (see package.json "test:auth") so the server-only modules load.
 */
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import type { Payload } from 'payload';

// Throwaway values for this process only
process.env.PAYLOAD_SECRET = crypto.randomBytes(24).toString('hex');
process.env.ENCRYPTION_KEY = crypto.randomBytes(32).toString('base64');

type Row = Record<string, unknown> & { id: number; email: string };
function fakePayload(rows: Row[]) {
  const mail: { to: string; subject: string; html: string }[] = [];
  const payload = {
    db: {
      findOne: async ({ where }: { where: { id: { equals: number } } }) => structuredClone(rows.find((r) => r.id === where.id.equals) ?? null),
      updateOne: async ({ id, data }: { id: number; data: Record<string, unknown> }) => {
        await new Promise((r) => setTimeout(r, 2)); // let concurrent calls interleave
        Object.assign(rows.find((r) => r.id === id)!, structuredClone(data));
      },
    },
    sendEmail: async (m: { to: string; subject: string; html: string }) => { mail.push(m); },
    logger: { warn() {}, error() {} },
  } as unknown as Payload;
  return { payload, mail, rows };
}

let srv: typeof import('../../lib/auth/two-factor-server');
let tf: typeof import('../../lib/auth/two-factor');
let rl: typeof import('../../lib/rate-limit');
before(async () => {
  srv = await import('../../lib/auth/two-factor-server');
  tf = await import('../../lib/auth/two-factor');
  rl = await import('../../lib/rate-limit');
});

const codeIn = (html: string) => html.match(/>(\d{6})</)?.[1] ?? '';

test('app setup: secret stored encrypted, a code turns it on, recovery codes returned once', async () => {
  const { payload, rows } = fakePayload([{ id: 1, email: 'a@example.com', twoFactorMethod: 'off', twoFactor: null }]);
  const setup = await srv.beginAppSetup(payload, 1);
  assert.ok(setup);
  const stored = JSON.stringify(rows[0].twoFactor);
  assert.ok(!stored.includes(setup.secret), 'secret is encrypted at rest');
  assert.equal((await srv.confirmAppSetup(payload, 1, '000000')).result, tf.totpAt(setup.secret, tf.totpStep()) === '000000' ? 'ok' : 'wrong');
  const r = await srv.confirmAppSetup(payload, 1, tf.totpAt(setup.secret, tf.totpStep()));
  assert.equal(r.result, 'ok');
  assert.equal(r.result === 'ok' && r.recoveryCodes.length, 10);
  assert.equal(rows[0].twoFactorMethod, 'app');
  const after = JSON.stringify(rows[0].twoFactor);
  assert.ok(!after.includes(setup.secret), 'still encrypted once on');
  assert.ok(r.result === 'ok' && !r.recoveryCodes.some((c) => after.includes(c)), 'recovery codes stored hashed');
  assert.equal(await srv.beginAppSetup(payload, 1), null, 'can’t start again while on');
});

test('sign-in with the app: the same code can’t be used twice, even at the same moment', async () => {
  const { payload } = fakePayload([{ id: 2, email: 'b@example.com', twoFactorMethod: 'off', twoFactor: null }]);
  const setup = (await srv.beginAppSetup(payload, 2))!;
  const now = tf.totpStep();
  // Setup used the current code; sign in with the next one
  await srv.confirmAppSetup(payload, 2, tf.totpAt(setup.secret, now - 1));
  const code = tf.totpAt(setup.secret, now);
  const [a, b] = await Promise.all([srv.checkSecondFactor(payload, 2, 'app', code, 'signin'), srv.checkSecondFactor(payload, 2, 'app', code, 'signin')]);
  assert.deepEqual([a.result, b.result].sort(), ['ok', 'wrong'], 'exactly one of two simultaneous uses works');
  assert.equal((await srv.checkSecondFactor(payload, 2, 'app', code, 'signin')).result, 'wrong', 'replay refused');
  assert.equal((await srv.checkSecondFactor(payload, 2, 'email', code, 'signin')).result, 'wrong', 'email codes aren’t accepted for an app account');
});

test('wrong codes lock the second step for 15 minutes, even for the right code', async () => {
  const { payload, rows } = fakePayload([{ id: 3, email: 'c@example.com', twoFactorMethod: 'off', twoFactor: null }]);
  const setup = (await srv.beginAppSetup(payload, 3))!;
  await srv.confirmAppSetup(payload, 3, tf.totpAt(setup.secret, tf.totpStep() - 1));
  const right = tf.totpAt(setup.secret, tf.totpStep());
  const wrong = right === '123456' ? '654321' : '123456';
  const results = [];
  for (let i = 0; i < 5; i++) results.push((await srv.checkSecondFactor(payload, 3, 'app', wrong, 'signin')).result);
  assert.deepEqual(results, ['wrong', 'wrong', 'wrong', 'wrong', 'locked']);
  assert.equal((await srv.checkSecondFactor(payload, 3, 'app', right, 'signin')).result, 'locked');
  assert.equal(await srv.sendEmailCode(payload, 3, 'signin'), 'locked', 'no codes sent while locked');
  // 15 minutes later
  (rows[0].twoFactor as { lockedUntil: number }).lockedUntil = Date.now() - 1;
  assert.equal((await srv.checkSecondFactor(payload, 3, 'app', right, 'signin')).result, 'ok');
});

test('email method: setup and sign-in codes arrive by email, work once, and the resend is throttled', async () => {
  const { payload, rows, mail } = fakePayload([{ id: 4, email: 'd@example.com', twoFactorMethod: 'off', twoFactor: null }]);
  assert.equal(await srv.sendEmailCode(payload, 4, 'setup'), 'sent');
  assert.equal(mail.length, 1);
  assert.ok(!/\d{6}/.test(mail[0].subject), 'code is not in the subject');
  const setupCode = codeIn(mail[0].html);
  assert.ok(!JSON.stringify(rows[0].twoFactor).includes(setupCode), 'only a hash is stored');
  const on = await srv.confirmEmailSetup(payload, 4, setupCode);
  assert.equal(on.result, 'ok');
  assert.equal(rows[0].twoFactorMethod, 'email');

  assert.equal(await srv.sendEmailCode(payload, 4, 'signin'), 'sent');
  assert.equal(await srv.sendEmailCode(payload, 4, 'signin'), 'wait', 'one email every 30 seconds');
  const code = codeIn(mail[mail.length - 1].html);
  assert.equal((await srv.checkSecondFactor(payload, 4, 'email', code, 'manage')).result, 'expired', 'sign-in code can’t confirm a settings change');
  assert.equal((await srv.checkSecondFactor(payload, 4, 'email', code, 'signin')).result, 'ok');
  assert.equal((await srv.checkSecondFactor(payload, 4, 'email', code, 'signin')).result, 'expired', 'replay refused');
});

test('recovery codes: each works once, sends an alert, and can be replaced; turning off clears everything', async () => {
  const { payload, rows, mail } = fakePayload([{ id: 5, email: 'e@example.com', twoFactorMethod: 'off', twoFactor: null }]);
  const setup = (await srv.beginAppSetup(payload, 5))!;
  const on = await srv.confirmAppSetup(payload, 5, tf.totpAt(setup.secret, tf.totpStep()));
  assert.equal(on.result, 'ok');
  const codes = on.result === 'ok' ? on.recoveryCodes : [];
  const r = await srv.checkSecondFactor(payload, 5, 'recovery', codes[0], 'signin');
  assert.deepEqual(r, { result: 'ok', recoveryLeft: 9 });
  assert.match(mail[mail.length - 1].subject, /recovery code was used/i);
  assert.equal((await srv.checkSecondFactor(payload, 5, 'recovery', codes[0], 'signin')).result, 'wrong', 'used code refused');

  const fresh = await srv.replaceRecoveryCodes(payload, 5);
  assert.equal(fresh?.length, 10);
  assert.equal((await srv.checkSecondFactor(payload, 5, 'recovery', codes[1], 'manage')).result, 'wrong', 'old codes stop working');
  assert.equal((await srv.checkSecondFactor(payload, 5, 'recovery', fresh![0], 'manage')).result, 'ok');

  await srv.turnOff(payload, 5);
  assert.equal(rows[0].twoFactorMethod, 'off');
  assert.equal(rows[0].twoFactor, null, 'secrets and codes forgotten');
  assert.equal((await srv.checkSecondFactor(payload, 5, 'recovery', fresh![1], 'signin')).result, 'wrong');
});

test('turning it on signs out every other browser; a discarded token’s session is removed', async () => {
  const future = new Date(Date.now() + 3_600_000).toISOString();
  const { payload, rows } = fakePayload([{ id: 6, email: 'f@example.com', sessions: [{ id: 'me', expiresAt: future }, { id: 'other', expiresAt: future }] }]);
  await srv.keepOnlySession(payload, 6, 'me');
  assert.deepEqual((rows[0].sessions as { id: string }[]).map((x) => x.id), ['me']);
  const token = `x.${Buffer.from(JSON.stringify({ sid: 'me' })).toString('base64url')}.y`;
  await srv.revokeTokenSession(payload, 6, token);
  assert.deepEqual(rows[0].sessions, []);
});

test('rate limits: per-IP code checks and code emails stop after their limit', () => {
  const ip = `test-${crypto.randomUUID()}`;
  const checks = Array.from({ length: 25 }, () => rl.hit('twofactor', ip));
  assert.equal(checks.filter(Boolean).length, rl.LIMITS.twofactor.max);
  assert.equal(checks[checks.length - 1], false);
  const mails = Array.from({ length: 10 }, () => rl.hit('twofactormail', ip));
  assert.equal(mails.filter(Boolean).length, rl.LIMITS.twofactormail.max);
});
