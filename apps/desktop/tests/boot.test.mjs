import assert from 'node:assert/strict';
import {
  link,
  mkdir,
  mkdtemp,
  readFile,
  rm,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { encodeSave } from '@kiln/core';
import { ProfileMirror } from '@kiln/platform';
import { BOOT_SCHEMA, openBoot } from '../../../packages/host/src/index.ts';
import { steamFiles } from '../main/cloud.mjs';
import { localFiles } from '../main/files.mjs';
import { diskAccess } from './access.mjs';

const boot = BOOT_SCHEMA.key;
const clean = encodeSave(BOOT_SCHEMA, BOOT_SCHEMA.fresh());
const key = 'hoof-and-yeet:fury';
const score = (best) =>
  JSON.stringify({ version: 20, data: { best, music: true, effects: true } });
const envelope = (text, revision = 9, format = 1) =>
  JSON.stringify({ format, revision, text });

async function folder(t) {
  const root = await mkdtemp(join(tmpdir(), 'fury-boot-'));
  t.after(() => rm(root, { force: true, recursive: true }));
  return root;
}

async function saveBeside(t, open, damage) {
  const root = await folder(t);
  const marker = join(root, 'boot.kv');
  const progress = join(root, 'progress.kv');
  const writer = open(root);
  await writer.load();
  assert.deepEqual(await writer.commit({ key, revision: 4, text: score(14) }), {
    revision: 4,
    status: 'ok',
  });
  await writer.close();
  const original = await readFile(progress);
  await writeFile(marker, damage);
  const files = open(root);
  const mirror = new ProfileMirror(
    files,
    await files.load(),
    diskAccess(false),
  );
  assert.equal(mirror.get(key), score(14));
  assert.deepEqual(openBoot(mirror, 1100).plan, {
    offer: null,
    crashes: 0,
    tier3: false,
  });
  assert.equal(mirror.set(boot, clean), 'blocked');
  assert.equal(mirror.set(key, score(99)), 'ok');
  assert.equal(await mirror.drain(), true);
  assert.equal(mirror.status(), 'saved');
  await files.close();
  const reopened = open(root);
  const rows = await reopened.load();
  await reopened.close();
  assert.equal(rows.find((row) => row.key === key).text, score(99));
  assert.deepEqual(await readFile(progress + '.previous'), original);
  return readFile(marker);
}

void test('Damaged and future boot envelopes leave a healthy campaign writable across restart', async (t) => {
  for (const damage of [
    '{',
    'null',
    Buffer.from([0xff]),
    envelope(clean, 0),
    envelope(clean, Number.MAX_SAFE_INTEGER),
    envelope(clean, Number.MAX_SAFE_INTEGER - 1),
    envelope(clean, 9, 2),
    envelope(null),
    envelope('{'),
    envelope(JSON.stringify({ version: BOOT_SCHEMA.version + 1, data: {} })),
  ])
    assert.deepEqual(
      await saveBeside(t, localFiles, damage),
      Buffer.from(damage),
    );
});

void test('A Steam account with a damaged boot marker can save without changing another account’s crash count', async (t) => {
  const root = await folder(t);
  const token = { game: 'fury', rules: 102, atMs: 1000, payload: { stop: 36 } };
  const unclean = encodeSave(BOOT_SCHEMA, { token, clean: false, crashes: 1 });
  const marker = join(root, 'boot.kv');
  await writeFile(marker, envelope(unclean));
  assert.deepEqual(await saveBeside(t, steamFiles, '{'), Buffer.from('{'));
  const files = steamFiles(root);
  const mirror = new ProfileMirror(
    files,
    await files.load(),
    diskAccess(false),
  );
  assert.deepEqual(openBoot(mirror, 1100).plan, {
    offer: token,
    crashes: 2,
    tier3: true,
  });
  assert.equal(await mirror.drain(), true);
  const data = { clean: true, crashes: 2, token: null };
  const updated = JSON.parse(await readFile(marker, 'utf8'));
  assert.equal(updated.revision, 10);
  assert.deepEqual(JSON.parse(updated.text), {
    version: BOOT_SCHEMA.version,
    data,
  });
  await files.close();
});

void test('Boot damage between load and commit blocks direct writes even after the bad file disappears', async (t) => {
  const root = await folder(t);
  const files = localFiles(root);
  const marker = join(root, 'boot.kv');
  const change = { key: boot, revision: 1, text: clean };
  await files.load();
  await writeFile(marker, '{');
  assert.equal((await files.commit(change)).status, 'blocked');
  assert.equal(await readFile(marker, 'utf8'), '{');
  await files.load();
  await rm(marker);
  assert.equal((await files.commit(change)).status, 'blocked');
  await files.load();
  assert.equal((await files.commit(change)).status, 'ok');
});

void test('Linked or non-file boot paths still refuse the profile and protect the source', async (t) => {
  const root = await folder(t);
  const marker = join(root, 'boot.kv');
  const original = join(root, 'other.kv');
  await writeFile(original, '{');
  await link(original, marker);
  await assert.rejects(localFiles(root).load(), /private save file/);
  await rm(marker);
  await mkdir(marker);
  await assert.rejects(steamFiles(root).load(), /private save file/);
  assert.equal(await readFile(original, 'utf8'), '{');
});

void test('When both files are damaged the profile refuses a campaign without promoting its previous copy', async (t) => {
  const root = await folder(t);
  const file = join(root, 'progress.kv');
  const previous = envelope(score(42));
  await writeFile(file, '{');
  await writeFile(file + '.previous', previous);
  await writeFile(join(root, 'boot.kv'), '{');
  const files = localFiles(root);
  await assert.rejects(files.load());
  const write = await files.commit({ key, revision: 10, text: score(6) });
  assert.equal(write.status, 'blocked');
  assert.equal(await readFile(file, 'utf8'), '{');
  assert.equal(await readFile(file + '.previous', 'utf8'), previous);
});
