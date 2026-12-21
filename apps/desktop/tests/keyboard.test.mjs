import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { localFiles } from '../main/files.mjs';
import { ProfileMirror } from '@kiln/platform';
import { diskAccess } from './access.mjs';

const keyboard = 'hoof-and-yeet:fury:keyboard';
const game = 'hoof-and-yeet:fury';
const gameText = JSON.stringify({ version: 13, data: { coins: 114 } });
const bindings = JSON.stringify({
  version: 1,
  data: { L: [{ code: 'KeyQ', label: 'Ä' }] },
});
async function temporary(t) {
  const root = await mkdtemp(join(tmpdir(), 'fury-keyboard-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  return root;
}

void test('Desktop keyboard changes survive a cold read without replacing campaign, legacy or boot data', async (t) => {
  const root = await temporary(t);
  const files = localFiles(root);
  await files.commit({ key: game, text: gameText, revision: 4 });
  const gameBytes = await readFile(join(root, 'progress.kv'));
  const mirror = new ProfileMirror(files, await files.load(), diskAccess(true));
  assert.equal(mirror.set(game, 'unwanted'), 'blocked');
  assert.equal(mirror.set(keyboard + ':test', bindings), 'blocked');
  assert.equal(mirror.set(keyboard, bindings), 'ok');
  assert.equal(await mirror.drain(), true);
  const restarted = localFiles(root);
  const disk = new ProfileMirror(
    restarted,
    await restarted.load(),
    diskAccess(false),
  );
  assert.equal(disk.get(keyboard), bindings);
  assert.equal(disk.get(game), gameText);
  const owner = JSON.parse(await readFile(join(root, 'keyboard.kv'), 'utf8'));
  assert.deepEqual(owner, { format: 1, revision: 5, text: bindings });
  const conflict = await restarted.commit({
    key: keyboard,
    text: null,
    revision: 5,
  });
  assert.equal(conflict.status, 'blocked');
  assert.deepEqual(await readFile(join(root, 'progress.kv')), gameBytes);
  assert.equal(disk.remove(keyboard), 'ok');
  assert.equal(await disk.drain(), true);
  const previous = JSON.parse(
    await readFile(join(root, 'keyboard.kv.previous'), 'utf8'),
  );
  assert.deepEqual(previous, owner);
  const after = new ProfileMirror(files, await files.load(), diskAccess(false));
  assert.equal(after.get(keyboard), null);
  assert.equal(after.get(game), gameText);
});

void test('A broken keyboard file stays protected while gameplay continues to save', async (t) => {
  const root = await temporary(t);
  const files = localFiles(root);
  await writeFile(join(root, 'keyboard.kv'), '{');
  const mirror = new ProfileMirror(
    files,
    await files.load(),
    diskAccess(false),
  );
  assert.equal(mirror.set(keyboard, bindings), 'blocked');
  assert.equal(mirror.get(keyboard), null);
  assert.equal(mirror.set(game, gameText), 'ok');
  assert.equal(await mirror.drain(), true);
  assert.equal(await readFile(join(root, 'keyboard.kv'), 'utf8'), '{');
  assert.equal(
    new ProfileMirror(files, await files.load(), diskAccess(false)).get(game),
    gameText,
  );
});

void test('Keyboard quota pressure cannot swallow an unrelated checkpoint queued behind it', async (t) => {
  const root = await temporary(t);
  const files = localFiles(root);
  let full = true;
  const mirror = new ProfileMirror(
    {
      commit: (job) =>
        job.key === keyboard && full
          ? Promise.resolve({ revision: job.revision, status: 'quota' })
          : files.commit(job),
    },
    await files.load(),
    diskAccess(false),
  );
  assert.equal(mirror.set(keyboard, bindings), 'ok');
  assert.equal(mirror.set(game, gameText), 'ok');
  assert.equal(await mirror.drain(), false);
  assert.equal(mirror.status(), 'quota');
  const stopped = new ProfileMirror(
    files,
    await files.load(),
    diskAccess(false),
  );
  assert.equal(stopped.get(game), gameText);
  assert.equal(stopped.get(keyboard), null);
  full = false;
  assert.equal(await mirror.drain(), true);
  const retried = new ProfileMirror(
    files,
    await files.load(),
    diskAccess(false),
  );
  assert.equal(retried.get(keyboard), bindings);
  assert.equal(retried.get(game), gameText);
});
