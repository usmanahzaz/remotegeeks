/**
 * The code download: every file of the version, in one folder named after the project, plus a .gitignore.
 * Run: npm run test:build
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { strFromU8, unzipSync } from 'fflate';
import { codeZip } from '@/lib/build/download';
import { starterFiles } from '@/lib/build/template';

test('the zip holds the project in one folder, with a .gitignore, and is the same every time', () => {
  const files = { ...starterFiles('Crumb Bakery'), 'src/pages/Menu.jsx': 'export default function Menu() { return <h1>Menu</h1>; }\n' };
  const { filename, data } = codeZip('Crumb Bakery', files);
  assert.equal(filename, 'crumb-bakery.zip');
  const out = unzipSync(data);
  const names = Object.keys(out).sort();
  assert.deepEqual(names, ['.gitignore', ...Object.keys(files)].map((p) => `crumb-bakery/${p}`).sort());
  assert.equal(strFromU8(out['crumb-bakery/src/pages/Menu.jsx']), files['src/pages/Menu.jsx']);
  assert.match(strFromU8(out['crumb-bakery/.gitignore']), /node_modules/);
  assert.deepEqual(codeZip('Crumb Bakery', files).data, data);
});
