import assert from 'node:assert/strict';
import test from 'node:test';
import fc from 'fast-check';
import {
  hashSeed,
  nextRandom,
  random,
  stateHash,
  stream,
} from '../src/index.ts';
import { readFixture } from './support/vectors.ts';

interface RngVectors {
  random: { seed: number; u32: number[] }[];
  hashSeed: { text: string; value: number }[];
}

const vectors = readFixture('rng-vectors.json') as RngVectors;
const SEED = { seed: 20261216 };
const UINT32 = 4294967296;

/** n draws of a generator as the uint32s they come from. */
function draws(next: () => number, n: number): number[] {
  return Array.from({ length: n }, () => next() * UINT32);
}

void test('random(seed) reproduces the first 1000 recorded draws of all five vector seeds bit for bit', () => {
  const recorded = Object.fromEntries(
    vectors.random.map(({ seed, u32 }) => [seed, u32]),
  );
  const replayed = Object.fromEntries(
    vectors.random.map(({ seed, u32 }) => [
      seed,
      draws(random(seed), u32.length),
    ]),
  );
  assert.deepEqual(Object.keys(replayed), [
    '0',
    '1',
    '11',
    '2024',
    '4294967295',
  ]);
  assert.deepEqual(replayed, recorded);
});

void test('nextRandom on a stream starting at seed >>> 0 draws exactly the recorded random(seed) sequence', () => {
  for (const { seed, u32 } of vectors.random) {
    const st = { s: seed >>> 0 };
    assert.deepEqual(
      draws(() => nextRandom(st), u32.length),
      u32,
    );
  }
});

void test('nextRandom equals random for any seed number, including negative, fractional and NaN seeds (fast-check)', () => {
  fc.assert(
    fc.property(
      fc.oneof(fc.integer(), fc.double()),
      fc.integer({ min: 1, max: 64 }),
      (seed, n) => {
        const st = { s: seed >>> 0 };
        assert.deepEqual(
          draws(() => nextRandom(st), n),
          draws(random(seed), n),
        );
      },
    ),
    { ...SEED, numRuns: 500 },
  );
});

void test('a stream saved as JSON mid-sequence continues with the same draws as the live stream', () => {
  fc.assert(
    fc.property(
      fc.integer({ min: 0, max: UINT32 - 1 }),
      fc.nat(50),
      (seed, k) => {
        const live = { s: seed };
        for (let i = 0; i < k; i += 1) nextRandom(live);
        const saved: { s: number } = JSON.parse(JSON.stringify(live));
        assert.equal(stateHash(saved), stateHash(live));
        assert.deepEqual(
          draws(() => nextRandom(saved), 20),
          draws(() => nextRandom(live), 20),
        );
      },
    ),
    { ...SEED, numRuns: 200 },
  );
});

void test('hashSeed reproduces all twenty recorded strings, among them the daily and stream seed forms', () => {
  const texts = vectors.hashSeed.map(({ text }) => text);
  assert.deepEqual(
    texts.map((text) => hashSeed(text)),
    vectors.hashSeed.map(({ value }) => value),
  );
  assert.deepEqual(
    texts.filter((text) => /^(fury-daily:|hoof-v9-)2026/.test(text)),
    ['fury-daily:2026-12-16', 'hoof-v9-2026-12-16'],
  );
  const recordedTwist = vectors.hashSeed.find(
    ({ text }) => text === 'fury:twist#11#3',
  );
  assert.equal(stream(11, 'fury:twist', 3).s, recordedTwist?.value);
});

void test('hashSeed gives the published FNV-1a values on ASCII and hashes an astral character as its high surrogate', () => {
  const published: [text: string, fnv: number][] = [
    ['', 0x811c9dc5],
    ['a', 0xe40c292c],
    ['foobar', 0xbf9cf968],
  ];
  assert.deepEqual(
    published.map(([text]) => hashSeed(text)),
    published.map(([, fnv]) => fnv),
  );
  const astral = ['\u{1F600}', '\u{1F601}', '\ud83d'].map((t) => hashSeed(t));
  assert.equal(new Set(astral).size, 1);
  assert.equal(hashSeed('x\u{1F600}y'), hashSeed('x\ud83dy'));
});

void test('hashSeed hashes lone surrogates as themselves, matching iteration by code point (fast-check)', () => {
  const byCodePoint = (text: string) => {
    let h = 0x811c9dc5;
    for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    return h >>> 0;
  };
  for (const text of ['\udc00', '\ud800', '\ud800\ud800\udc00', '\udc00\ud800'])
    assert.equal(hashSeed(text), byCodePoint(text), JSON.stringify(text));
  fc.assert(
    fc.property(fc.string({ unit: 'binary' }), (text) => {
      assert.equal(hashSeed(text), byCodePoint(text));
    }),
    { ...SEED, numRuns: 500 },
  );
});

void test('stream(seed, label, ...keys) seeds from hashSeed of label#seed#keys with the seed as a uint32', () => {
  assert.deepEqual(stream(7, 'fury:twist', 3), {
    s: hashSeed('fury:twist#7#3'),
  });
  assert.deepEqual(stream(-1, 'fury:offer', 2, 0), {
    s: hashSeed('fury:offer#4294967295#2#0'),
  });
  assert.deepEqual(stream(11, 'fury:mutators'), {
    s: hashSeed('fury:mutators#11'),
  });
  assert.deepEqual(stream(5, 'a', -0), stream(5, 'a', 0));
  fc.assert(
    fc.property(
      fc.double(),
      fc.string().filter((label) => !label.includes('#')),
      fc.array(fc.integer({ min: -1e9, max: 1e9 }), { maxLength: 4 }),
      (seed, label, keys) => {
        const text =
          label + '#' + (seed >>> 0) + keys.map((k) => '#' + k).join('');
        const st = stream(seed, label, ...keys);
        assert.equal(st.s, hashSeed(text));
        assert.deepEqual(
          draws(() => nextRandom(st), 8),
          draws(random(hashSeed(text)), 8),
        );
      },
    ),
    { ...SEED, numRuns: 300 },
  );
});

void test('streams differ when any key, the label or the seed differs, for the Fury derivations', () => {
  const seen = new Map<number, string>();
  for (const label of [
    'fury:twist',
    'fury:wave',
    'fury:boss-side',
    'fury:offer',
  ])
    for (let seed = 0; seed < 4; seed += 1)
      for (let key = 0; key < 16; key += 1) {
        const name = label + ' ' + seed + ' ' + key;
        const { s } = stream(seed, label, key);
        assert.equal(
          seen.get(s),
          undefined,
          name + ' collides with ' + seen.get(s),
        );
        seen.set(s, name);
      }
  assert.equal(seen.size, 256);
});

void test('stream throws a RangeError for a label holding # and for keys that are not safe integers', () => {
  assert.throws(() => stream(1, 'a#b'), /contains '#'/);
  for (const key of [1.5, Number.NaN, Number.POSITIVE_INFINITY, 2 ** 53])
    assert.throws(() => stream(1, 'fury:wave', key), RangeError, String(key));
});
