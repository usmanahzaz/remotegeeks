import { test } from 'node:test';
import assert from 'node:assert/strict';
import { matchBuiltIn } from '../../lib/launchpad/abuse';

test('blocks miners, pools and phishing kits', () => {
  assert.equal(matchBuiltIn('{"scripts":{"start":"./xmrig -o pool:3333"}}'), 'crypto-mining software');
  assert.equal(matchBuiltIn('node index.js --url stratum+tcp://example:4444'), 'a mining pool connection');
  assert.equal(matchBuiltIn('RUN wget https://gulf.moneroocean.stream/x.sh'), 'a mining pool');
  assert.equal(matchBuiltIn('git clone evilginx2'), 'a known phishing kit');
});

test('ordinary apps pass', () => {
  for (const ok of ['{"scripts":{"start":"next start"}}', 'FROM node:20\nCMD ["node","server.js"]', 'web: gunicorn app:app', 'kitefield/store', 'mining-data-dashboard']) {
    assert.equal(matchBuiltIn(ok), null, ok);
  }
});
