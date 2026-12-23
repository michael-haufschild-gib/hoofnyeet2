import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import sharp from 'sharp';
import { desktopHost } from '../desktop.mjs';
import {
  sourceOrigin,
  playerReply,
} from '../../../apps/desktop/main/origin.mjs';
import { repo } from '../../portable/source.mjs';

const index = {
  type: 'text/html',
  path: '/index.html',
  url: '/index.html',
  bytes: 1,
  digest: 'f'.repeat(64),
};

async function launcher() {
  const files = new Map();
  await desktopHost(files, [index]);
  return files;
}

function source() {
  return sharp(
    readFileSync(
      new URL(
        '../../../assets/source-art/arcade/launcher.png',
        import.meta.url,
      ),
    ),
  );
}

void test('the packaged application includes the main process recovery path outside the player origin', async () => {
  const files = await launcher();
  const install = readFileSync(
    new URL('../../../apps/desktop/main/recovery.mjs', import.meta.url),
  );
  assert.deepEqual(files.get('app/recovery.mjs'), install);
  const response = await playerReply(repo, [index])(
    new Request(sourceOrigin + '/recovery.mjs'),
  );
  assert.equal(response.status, 404);
});
void test('the desktop launcher contains the Buttercup painting at Dock resolution without exposing native icons to the renderer', async () => {
  const files = await launcher();
  const dock = files.get('app/buttercup.png');
  assert.ok(Buffer.isBuffer(dock));
  const expected = await source().resize(512).raw().toBuffer();
  const decoded = await sharp(dock).raw().toBuffer();
  assert.equal(decoded.equals(expected), true);
  const serve = playerReply(repo, [index]);
  for (const file of ['buttercup.ico', 'buttercup.png']) {
    const response = await serve(new Request(sourceOrigin + '/' + file));
    assert.equal(response.status, 404);
  }
});

void test('the Windows launcher points every DPI slot to its own complete RGBA rendition of Buttercup', async () => {
  const bytes = (await launcher()).get('app/buttercup.ico');
  assert.ok(Buffer.isBuffer(bytes));
  const sides = [16, 20, 24, 32, 40, 48, 64, 256];
  assert.deepEqual([...bytes.subarray(0, 6)], [0, 0, 1, 0, sides.length, 0]);
  let end = 6 + sides.length * 16;
  for (const [i, side] of sides.entries()) {
    const at = 6 + i * 16;
    const px = side % 256;
    assert.deepEqual(
      [...bytes.subarray(at, at + 8)],
      [px, px, 0, 0, 1, 0, 32, 0],
    );
    const start = bytes.readUInt32LE(at + 12);
    assert.equal(start, end);
    end = start + bytes.readUInt32LE(at + 8);
    const { data, info } = await sharp(bytes.subarray(start, end))
      .raw()
      .toBuffer({ resolveWithObject: true });
    assert.deepEqual([info.width, info.height, info.channels], [side, side, 4]);
    const expected = await source().resize(side).ensureAlpha().raw().toBuffer();
    assert.equal(data.equals(expected), true, 'Wrong art at ' + side);
  }
  assert.equal(end, bytes.length);
});
