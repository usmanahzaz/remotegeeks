import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mediaRead } from '../../cms/collections/Media';

/*
 * Private files (support attachments in media/ticket-files, app archives in media/launchpad-bundles) sit inside the
 * public media folder. The public address /api/media/file/<name> must only serve files that belong to a Media record.
 */
const req = { user: null } as never;

test('media file downloads must match a Media record (private files in sub-folders are refused)', async () => {
  const r = await mediaRead({ req, isReadingStaticFile: true, data: { filename: 'ticket-files/secret.png' } } as never);
  assert.equal(typeof r, 'object', 'a file download must be checked against Media records, not allowed outright');
  assert.deepEqual(r, { filename: { exists: true } });
});

test('listing and reading Media records stays public (the website shows these images)', async () => {
  assert.equal(await mediaRead({ req } as never), true);
});
