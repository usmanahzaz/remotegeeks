import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'crypto';
import { loginToken } from '../../lib/launchpad/login-token';

test('sign-in token: expiry, random part and a signature the app can check', () => {
  const now = Date.UTC(2026, 11, 5, 12, 0, 0);
  const tok = loginToken('secret', now, 120);
  const [exp, nonce, sig] = tok.split('.');
  assert.equal(Number(exp), now / 1000 + 120);
  assert.match(nonce, /^[A-Za-z0-9_-]{16,64}$/);
  assert.equal(sig, crypto.createHmac('sha256', 'secret').update(`${exp}.${nonce}`).digest('base64url'));
  assert.notEqual(loginToken('secret', now), tok, 'every link is different');
});
