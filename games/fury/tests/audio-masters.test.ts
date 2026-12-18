import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';

interface Print {
  id: string;
  filename: string;
  channels: number;
  sampleRate: number;
  peakDBFS: number;
  bytes: number;
  mix?: { sha256: string; source: string };
}

void test('the softened landing and prop recordings keep their measured mono masters at phone size', () => {
  const read = (path: string) =>
    readFileSync(new URL('../../../' + path, import.meta.url));
  const ledger: { artifacts: Print[]; totalBytes: number } = JSON.parse(
    read('public/audio/manifest.json').toString(),
  );
  let mastered = 0;
  const names = new Set<string>();
  for (const p of ledger.artifacts) {
    if (!p.mix) continue;
    const bytes = read('public/audio/' + p.filename);
    assert.equal(
      p.mix.sha256,
      createHash('sha256').update(bytes).digest('hex'),
    );
    assert.equal(bytes.length, p.bytes);
    assert.equal(p.channels, 1);
    assert.equal(p.sampleRate, 22050);
    assert.equal(p.peakDBFS <= -4 && p.peakDBFS >= -18, true, p.id);
    names.add(p.id);
    mastered += p.bytes;
  }
  for (const id of [
    'ring',
    'equip',
    'squish',
    'coin',
    'bone-pop',
    'organ-windup',
    'retina-zap',
    'baler',
    'piano',
    'sausage-march',
  ])
    assert.equal(names.has(id), true, 'missing softened ' + id);
  const sound = ledger.artifacts.find((p) => p.id === 'squish');
  assert.equal(sound?.mix?.source, 'assets/audio/pit/custard-boot.mp3');
  assert.equal(
    ledger.artifacts.reduce((n, p) => n + p.bytes, 0),
    ledger.totalBytes,
  );
  assert.equal(mastered < 237939, true);
});

void test('the three earned attacks and charge chime keep their exact mastered length with headroom', () => {
  const publicAudio = new URL('../../../public/audio/', import.meta.url);
  const ledger: {
    artifacts: (Print & {
      duration: number;
      originalDuration: number;
      sha256?: string;
    })[];
  } = JSON.parse(readFileSync(new URL('manifest.json', publicAudio), 'utf8'));
  let total = 0;
  for (const id of ['assquake', 'dung-fu', 'meat-spin', 'saddle-up']) {
    const take = ledger.artifacts.find((a) => a.id === id);
    if (!take) throw new Error('No master for ' + id);
    const file = readFileSync(new URL(take.filename, publicAudio));
    assert.equal(take.sha256, createHash('sha256').update(file).digest('hex'));
    assert.equal(take.bytes, file.length);
    assert.equal(take.sampleRate, 22050);
    assert.equal(take.duration, take.originalDuration);
    assert.equal(take.channels, 1);
    assert.ok(take.peakDBFS <= -4 && take.peakDBFS >= -12, id);
    total += file.length;
  }
  assert.equal(total, 37160);
});
