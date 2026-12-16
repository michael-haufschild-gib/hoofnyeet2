import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { hashSeed, random } from '../lib/game/content';

interface RngVectors {
  random: { seed: number; u32: number[] }[];
  hashSeed: { text: string; value: number }[];
}

const vectors: RngVectors = JSON.parse(
  readFileSync(new URL('fixtures/rng-vectors.json', import.meta.url), 'utf8'),
);

void test('random(seed) reproduces the first 1000 recorded draws of all five seeds bit for bit', () => {
  assert.deepEqual(
    vectors.random.map((entry) => entry.seed),
    [0, 1, 11, 2024, 4294967295],
  );
  for (const { seed, u32 } of vectors.random) {
    const draw = random(seed);
    const got = u32.map(() => draw() * 4294967296);
    assert.deepEqual(got, u32, 'seed ' + seed);
  }
});

void test('every recorded draw is a whole uint32 over 2^32, so it fits [0, 1) exactly', () => {
  for (const { u32 } of vectors.random) {
    assert.equal(u32.length, 1000);
    assert.equal(
      u32.every((n) => Number.isInteger(n) && n >= 0 && n < 2 ** 32),
      true,
    );
  }
});

void test('hashSeed reproduces all twenty recorded strings, including the daily seed forms', () => {
  assert.equal(vectors.hashSeed.length, 20);
  for (const { text, value } of vectors.hashSeed)
    assert.equal(hashSeed(text), value, JSON.stringify(text));
  const texts = vectors.hashSeed.map((entry) => entry.text);
  assert.ok(texts.includes('fury-daily:2026-12-16'));
  assert.ok(texts.includes('hoof-v9-2026-12-16'));
});

void test('hashSeed is standard FNV-1a on ASCII and hashes only the high surrogate of an astral character', () => {
  assert.equal(hashSeed(''), 0x811c9dc5);
  assert.equal(hashSeed('a'), 0xe40c292c);
  assert.equal(hashSeed('foobar'), 0xbf9cf968);
  assert.equal(hashSeed('\u{1F600}'), hashSeed('\u{1F601}'));
  assert.equal(hashSeed('\u{1F600}'), hashSeed('\ud83d'));
});
