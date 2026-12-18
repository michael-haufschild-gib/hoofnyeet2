import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import test from 'node:test';
import { AUDIO_IDS } from '../src/audio/ids';

const AUDIO = new URL('../../../public/audio/', import.meta.url);

interface Delivered {
  id: string;
  filename: string;
}

function delivered(): Delivered[] {
  const manifest: { artifacts: Delivered[] } = JSON.parse(
    readFileSync(new URL('manifest.json', AUDIO), 'utf8'),
  );
  return manifest.artifacts;
}

void test('AUDIO_IDS names exactly the 102 recordings public/audio/manifest.json ships, each a file over 100 bytes', () => {
  const files = delivered();
  assert.equal(files.length, 102);
  assert.deepEqual(
    [...new Set(files.map((file) => file.id))].sort(),
    [...AUDIO_IDS].sort(),
  );
  const small = files.filter(
    (file) => statSync(new URL(file.filename, AUDIO)).size <= 100,
  );
  assert.deepEqual(small, []);
});
