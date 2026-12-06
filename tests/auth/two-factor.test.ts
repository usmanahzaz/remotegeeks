import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  base32Decode, base32Encode, checkEmailCode, cleanCode, codeHash, EMAIL_CODE_TTL_MS, isLocked, LOCK_MS, makePending, maskEmail,
  MAX_FAILURES, newEmailCode, newRecoveryCodes, newTotpSecret, otpauthUri, PENDING_TTL_MS, readPending, recordFailure, recordSuccess,
  totpAt, totpStep, useRecoveryCode, verifyTotp, canResendEmail, type TwoFactorState,
} from '../../lib/auth/two-factor';

const SECRET = 'server-secret-'.repeat(4);

test('TOTP matches the RFC 6238 test vectors (SHA-1)', () => {
  // RFC 6238 appendix B: key "12345678901234567890", 8-digit codes; the last 6 digits are the 6-digit code
  const key = base32Encode(Buffer.from('12345678901234567890'));
  const vectors: [number, string][] = [[59, '94287082'], [1111111109, '07081804'], [1111111111, '14050471'], [1234567890, '89005924'], [2000000000, '69279037']];
  for (const [t, code8] of vectors) assert.equal(totpAt(key, Math.floor(t / 30)), code8.slice(-6), `t=${t}`);
});

test('base32 round-trips and app secrets are 160 bits', () => {
  for (let i = 0; i < 20; i++) {
    const b = crypto.randomBytes(i);
    assert.deepEqual(base32Decode(base32Encode(b)), b);
  }
  const s = newTotpSecret();
  assert.match(s, /^[A-Z2-7]{32}$/);
  assert.equal(base32Decode(s).length, 20);
  assert.equal(base32Decode('jbsw y3dp-ehpk 3pxp').toString('hex'), base32Decode('JBSWY3DPEHPK3PXP').toString('hex'), 'spaces, dashes and lower case are fine');
});

test('TOTP: the current code works, ±30 seconds of clock drift is allowed, older codes are not', () => {
  const secret = newTotpSecret();
  const now = 1_800_000_000_000;
  const step = totpStep(now);
  assert.equal(verifyTotp(secret, totpAt(secret, step), null, now), step);
  assert.equal(verifyTotp(secret, totpAt(secret, step - 1), null, now), step - 1, 'phone 30 seconds slow');
  assert.equal(verifyTotp(secret, totpAt(secret, step + 1), null, now), step + 1, 'phone 30 seconds fast');
  assert.equal(verifyTotp(secret, totpAt(secret, step - 2), null, now), null, 'a minute old');
  assert.equal(verifyTotp(secret, totpAt(secret, step + 2), null, now), null, 'a minute ahead');
  const c = totpAt(secret, step);
  assert.equal(verifyTotp(secret, `${c.slice(0, 3)} ${c.slice(3)}`, null, now), step, 'typed with a space');
  for (const bad of ['', '12345', '1234567', 'abcdef', '12 34 5a']) assert.equal(verifyTotp(secret, bad, null, now), null, bad);
  assert.equal(verifyTotp(newTotpSecret(), c, null, now), null, 'another account’s secret');
});

test('TOTP: a code that was already used (or an older one) is refused', () => {
  const secret = newTotpSecret();
  const now = 1_800_000_000_000;
  const step = totpStep(now);
  const used = verifyTotp(secret, totpAt(secret, step), null, now);
  assert.equal(used, step);
  assert.equal(verifyTotp(secret, totpAt(secret, step), used, now), null, 'same code again');
  assert.equal(verifyTotp(secret, totpAt(secret, step), used, now + 20_000), null, 'same code again, still in its window');
  assert.equal(verifyTotp(secret, totpAt(secret, step - 1), used, now), null, 'older code after a newer one');
  assert.equal(verifyTotp(secret, totpAt(secret, step + 1), used, now + 30_000), step + 1, 'the next code works');
});

test('authenticator QR address carries the issuer, account and settings', () => {
  const uri = otpauthUri('JBSWY3DPEHPK3PXP', 'sam@example.com');
  assert.equal(uri, 'otpauth://totp/RemoteGeeks%3Asam%40example.com?secret=JBSWY3DPEHPK3PXP&issuer=RemoteGeeks&algorithm=SHA1&digits=6&period=30');
});

test('email codes: 6 digits, only a keyed hash is stored, single use', () => {
  const now = 1_000_000;
  const { code, stored } = newEmailCode(SECRET, 'signin', now);
  assert.match(code, /^\d{6}$/);
  assert.ok(!JSON.stringify(stored).includes(code), 'the code itself is not stored');
  const state: TwoFactorState = { emailCode: stored };
  const ok = checkEmailCode(SECRET, state, 'signin', code, now + 1000);
  assert.equal(ok.result, 'ok');
  assert.equal(ok.state.emailCode, null, 'used up');
  assert.equal(checkEmailCode(SECRET, ok.state, 'signin', code, now + 2000).result, 'none', 'replay refused');
});

test('email codes: expire after 10 minutes, belong to one purpose, and die after 5 wrong tries', () => {
  const now = 1_000_000;
  const { code, stored } = newEmailCode(SECRET, 'signin', now);
  const state: TwoFactorState = { emailCode: stored };
  assert.equal(checkEmailCode(SECRET, state, 'signin', code, now + EMAIL_CODE_TTL_MS + 1).result, 'expired');
  assert.equal(checkEmailCode(SECRET, state, 'manage', code, now).result, 'none', 'a sign-in code can’t turn two-step off');
  assert.equal(checkEmailCode('another-server-secret-another', state, 'signin', code, now).result, 'wrong', 'hash is keyed');

  let s2 = state;
  const wrong = code === '000000' ? '111111' : '000000';
  for (let i = 1; i < 5; i++) {
    const r = checkEmailCode(SECRET, s2, 'signin', wrong, now);
    assert.equal(r.result, 'wrong');
    assert.equal(r.state.emailCode?.attempts, i);
    s2 = r.state;
  }
  const fifth = checkEmailCode(SECRET, s2, 'signin', wrong, now);
  assert.equal(fifth.state.emailCode, null, 'fifth wrong try throws the code away');
  assert.equal(checkEmailCode(SECRET, fifth.state, 'signin', code, now).result, 'none', 'the right code no longer works either');
});

test('email codes: one send every 30 seconds', () => {
  const { stored } = newEmailCode(SECRET, 'signin', 1_000_000);
  assert.equal(canResendEmail({ emailCode: stored }, 1_010_000), false);
  assert.equal(canResendEmail({ emailCode: stored }, 1_030_000), true);
  assert.equal(canResendEmail({}, 0), true);
});

test('recovery codes: 10 different codes, stored hashed, each works once', () => {
  const { codes, hashes } = newRecoveryCodes(SECRET);
  assert.equal(codes.length, 10);
  assert.equal(new Set(codes).size, 10);
  for (const c of codes) assert.match(c, /^[a-z2-9]{4}-[a-z2-9]{4}-[a-z2-9]{2}$/);
  assert.ok(!hashes.some((h) => codes.some((c) => h.includes(c.replace(/-/g, '')))), 'codes are not stored');

  let state: TwoFactorState = { recovery: hashes };
  const used = useRecoveryCode(SECRET, state, codes[3]);
  assert.ok(used);
  assert.equal(used.recovery?.length, 9);
  state = used;
  assert.equal(useRecoveryCode(SECRET, state, codes[3]), null, 'same code twice');
  assert.ok(useRecoveryCode(SECRET, state, ` ${codes[5].toUpperCase().replace(/-/g, ' ')} `), 'case, spaces and dashes don’t matter');
  assert.equal(useRecoveryCode(SECRET, state, 'abcd-efgh-jk'), null, 'made-up code');
  assert.equal(useRecoveryCode('another-server-secret-another', state, codes[0]), null, 'hash is keyed');
  assert.equal(useRecoveryCode(SECRET, {}, codes[0]), null, 'no codes stored');
  assert.equal(codeHash(SECRET, 'recovery', 'x'), codeHash(SECRET, 'recovery', 'x'));
});

test('wrong codes: the fifth in a row locks the second step for 15 minutes; a right code resets the count', () => {
  const now = 5_000_000;
  let state: TwoFactorState = {};
  for (let i = 1; i < MAX_FAILURES; i++) {
    state = recordFailure(state, now);
    assert.equal(state.failures, i);
    assert.equal(isLocked(state, now), false);
  }
  state = recordFailure(state, now);
  assert.equal(isLocked(state, now), true);
  assert.equal(isLocked(state, now + LOCK_MS - 1), true);
  assert.equal(isLocked(state, now + LOCK_MS + 1), false, 'unlocks after 15 minutes');
  const almost = recordFailure(recordFailure({}, now), now);
  assert.equal(recordSuccess(almost).failures, 0);
});

test('half-signed-in cookie: right account, unforgeable, 10 minutes', () => {
  const now = 1_000;
  const v = makePending(SECRET, 42, now);
  assert.equal(readPending(SECRET, v, now + 1), 42);
  assert.equal(readPending(SECRET, v.replace(/^42\./, '43.'), now + 1), null, 'another account');
  assert.equal(readPending('another-server-secret-another', v, now + 1), null, 'another key');
  assert.equal(readPending(SECRET, v, now + PENDING_TTL_MS + 1), null, 'expired');
  assert.notEqual(makePending(SECRET, 42, now), v, 'random each time');
  for (const bad of [undefined, null, '', 'x', '42.9999999999999', '42.9999999999999.n.sig', 'a.b.c.d']) assert.equal(readPending(SECRET, bad, now), null, String(bad));
  assert.equal(readPending('', v, now), null, 'no secret configured');
});

test('small helpers', () => {
  assert.equal(cleanCode(' 123-456 '), '123456');
  assert.equal(maskEmail('sam@example.com'), 's••@example.com');
  assert.equal(maskEmail('a@b.co'), 'a••@b.co');
});
