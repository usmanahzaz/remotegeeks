import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isPrivateAddress } from '../../lib/launchpad/provider/coolify';
import { toProposal } from '../../lib/launchpad/ai/tools';

test('HTTPS probe refuses private and reserved addresses', () => {
  for (const ip of ['127.0.0.1', '10.1.2.3', '172.16.0.1', '172.31.255.1', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '::1', 'fd00::1', 'fe80::1', '::ffff:10.0.0.1'])
    assert.equal(isPrivateAddress(ip), true, ip);
  for (const ip of ['8.8.8.8', '104.16.1.1', '172.32.0.1', '2606:4700::1'])
    assert.equal(isPrivateAddress(ip), false, ip);
});

test('assistant proposals that change commands or set model-written values need a second confirmation', () => {
  assert.equal(toProposal('set_build_commands', { install_command: null, build_command: null, start_command: 'npm start', reason: 'x' })?.destructive, true);
  assert.equal(toProposal('set_env_var', { key: 'NODE_ENV', value: 'production', reason: 'x' })?.destructive, true);
  assert.equal(toProposal('set_env_var', { key: 'API_KEY', value: null, reason: 'x' })?.destructive, false);
  assert.equal(toProposal('set_port', { port: 3000, reason: 'x' })?.destructive, false);
});

test('storage agent: only the exact 32+ character secret is accepted', async () => {
  const { agentAuthorised } = await import('../../lib/launchpad/storage');
  const before = process.env.LAUNCHPAD_STORAGE_AGENT_SECRET;
  process.env.LAUNCHPAD_STORAGE_AGENT_SECRET = 'k'.repeat(40);
  try {
    assert.equal(agentAuthorised(`Bearer ${'k'.repeat(40)}`), true);
    assert.equal(agentAuthorised(`Bearer ${'k'.repeat(39)}x`), false);
    assert.equal(agentAuthorised(null), false);
    process.env.LAUNCHPAD_STORAGE_AGENT_SECRET = 'short';
    assert.equal(agentAuthorised('Bearer short'), false, 'weak secrets are refused');
  } finally {
    process.env.LAUNCHPAD_STORAGE_AGENT_SECRET = before;
  }
});
