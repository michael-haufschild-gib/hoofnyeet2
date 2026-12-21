import assert from 'node:assert/strict';
import { test } from 'node:test';
import { join } from 'node:path';
import {
  mkdtempSync,
  writeFileSync,
  unlinkSync,
  rmSync,
  symlinkSync,
} from 'node:fs';
import { verifyFiles, sealFiles, payloads } from '../scripts/artifacts.mjs';
import { home } from '../scripts/sources.mjs';

void test('A local place cannot clean an unrelated file, a modified receipt or a symlink', () => {
  const folder = mkdtempSync(join(home, 'tmp', 'ownership-'));
  try {
    for (const name of payloads(42))
      writeFileSync(join(folder, name), name, { flag: 'wx' });
    sealFiles(folder, 42);
    const data = verifyFiles(folder, 42);
    assert.equal(data.rules, 42);
    assert.throws(() => verifyFiles(folder, 43), /unowned|revision/);
    const unknown = join(folder, 'user-file');
    writeFileSync(unknown, 'preserve');
    assert.throws(() => verifyFiles(folder, 42), /unowned/);
    unlinkSync(unknown);
    const sample = join(folder, 'linked.json');
    writeFileSync(sample, 'changed');
    assert.throws(() => verifyFiles(folder, 42), /modified/);
    unlinkSync(sample);
    symlinkSync(join(folder, 'place.json'), sample);
    assert.throws(() => verifyFiles(folder, 42), /unexpected/);
  } finally {
    rmSync(folder, { recursive: true });
  }
});
