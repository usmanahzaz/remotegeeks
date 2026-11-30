import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseArgs } from '../../packages/launchpad-cli/bin/launchpad.mjs';

test('CLI arguments: commands, values and switches', () => {
  assert.deepEqual(parseArgs(['deploy', '--app', 'store-7k2']), { _: ['deploy'], flags: { app: 'store-7k2' } });
  assert.deepEqual(parseArgs(['deploy', '--no-wait', '--app=store']), { _: ['deploy'], flags: { 'no-wait': true, app: 'store' } });
  assert.deepEqual(parseArgs(['logs', '--build', '--lines', '50']), { _: ['logs'], flags: { build: true, lines: '50' } });
  assert.deepEqual(parseArgs(['env', 'set', 'A=1', 'B=two=2', '--app', 'x']), { _: ['env', 'set', 'A=1', 'B=two=2'], flags: { app: 'x' } });
});
