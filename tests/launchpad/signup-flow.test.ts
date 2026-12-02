import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeSignupProof, readSignupProof, SIGNUP_PROOF_TTL_MS } from '../../lib/panel/signup-proof';
import { verifyEmailHtml } from '../../cms/emails';
import { isSafeNext } from '../../lib/panel/next';

const SECRET = 's'.repeat(40);

test('sign-up proof: only the browser that created the account, only that account, for two days', () => {
  const proof = makeSignupProof(SECRET, 42, 1_000);
  assert.equal(readSignupProof(SECRET, proof, 2_000), 42);
  assert.equal(readSignupProof(SECRET, proof.replace(/^42\./, '43.'), 2_000), null, 'another account');
  assert.equal(readSignupProof('other-secret-other-secret-other-secret', proof, 2_000), null, 'another key');
  assert.equal(readSignupProof(SECRET, proof, 1_000 + SIGNUP_PROOF_TTL_MS + 1), null, 'expired');
  for (const bad of [undefined, null, '', 'x', '42.99999999999999', 'a.b.c']) assert.equal(readSignupProof(SECRET, bad, 2_000), null, String(bad));
  assert.equal(readSignupProof('', proof, 2_000), null, 'no secret configured');
});

test('confirmation email: returns to the address they signed up on and carries where they were heading', () => {
  const next = '/panel/launchpad/plans?plan=launchpad-starter&interval=month';
  const html = verifyEmailHtml('abc123', 'Sam', { origin: 'https://portal.remotegeeks.com', next });
  assert.match(html, /href="https:\/\/portal\.remotegeeks\.com\/panel\/verify\?token=abc123&(amp;)?next=%2Fpanel%2Flaunchpad%2Fplans%3Fplan%3Dlaunchpad-starter%26interval%3Dmonth"/);
  assert.match(html, /Confirm email and continue/);
  const plain = verifyEmailHtml('abc123', 'Sam');
  assert.match(plain, /\/panel\/verify\?token=abc123"/);
  assert.ok(!plain.includes('next='));
  assert.equal(isSafeNext(next), true);
});
