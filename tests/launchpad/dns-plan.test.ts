import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planDnsChanges, unquoteTxt } from '../../lib/email/dns-plan';

test('TXT values in quotes (and split into parts) are read as the record means them', () => {
  assert.equal(unquoteTxt('"v=spf1 include:_spf.google.com ~all"'), 'v=spf1 include:_spf.google.com ~all');
  assert.equal(unquoteTxt('"v=spf1 include:a.example " "~all"'), 'v=spf1 include:a.example ~all');
  assert.equal(unquoteTxt('v=spf1 -all'), 'v=spf1 -all');
});

test('SPF merge on a quoted record gives one valid record with every sender kept', () => {
  const required = [{ purpose: 'SPF', type: 'TXT', host: '@', value: 'v=spf1 include:spf.titan.email ~all' }] as never;
  const current = [{ type: 'TXT', host: '@', value: '"v=spf1 include:_spf.google.com ~all"', ttl: 3600 }] as never;
  const plan = planDnsChanges(required, current);
  assert.equal(plan.replace.length, 1);
  assert.equal(plan.replace[0].to.value, 'v=spf1 include:_spf.google.com include:spf.titan.email ~all');
});
