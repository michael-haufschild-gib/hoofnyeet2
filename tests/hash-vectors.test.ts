import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import fc from 'fast-check';
import {
  canonicalJson,
  decodeVector,
  eventHash,
  fnv1a,
  type NonFinite,
  StateShapeError,
  stateHash,
} from './support/golden';

interface HashVectors {
  fnv: { text: string; h1: string; h2: string }[];
  hashes: {
    name: string;
    mode: NonFinite;
    value: unknown;
    canonical: string;
    hash: string;
  }[];
  errors: { name: string; mode: NonFinite; value: unknown; path: string }[];
}

const vectors: HashVectors = JSON.parse(
  readFileSync(new URL('fixtures/hash-vectors.json', import.meta.url), 'utf8'),
);

const hex8 = (n: number) => n.toString(16).padStart(8, '0');

void test('fnv1a reproduces both recorded halves, h2 seeded from h1 xor 0x9e3779b9', () => {
  for (const { text, h1, h2 } of vectors.fnv) {
    const first = fnv1a(text);
    assert.equal(hex8(first), h1, JSON.stringify(text));
    assert.equal(hex8(fnv1a(text, (first ^ 0x9e3779b9) >>> 0)), h2);
  }
});

void test('fnv1a matches published FNV-1a 32 values and hashes UTF-16 units, not bytes', () => {
  assert.equal(fnv1a(''), 0x811c9dc5);
  assert.equal(fnv1a('a'), 0xe40c292c);
  assert.equal(fnv1a('foobar'), 0xbf9cf968);
  const astral = '\u{1F600}';
  const units = Math.imul(
    Math.imul(0x811c9dc5 ^ 0xd83d, 16777619) ^ 0xde00,
    16777619,
  );
  assert.equal(fnv1a(astral), units >>> 0);
});

void test('every hash vector yields its recorded canonical JSON and its sixteen-digit hash', () => {
  const names = new Set(vectors.hashes.map((entry) => entry.name));
  for (const want of ['sorted keys', 'undefined keys skipped', 'negative zero'])
    assert.ok(names.has(want), want);
  assert.ok(vectors.hashes.some((entry) => entry.mode === 'legacy'));
  for (const { name, mode, value, canonical, hash } of vectors.hashes) {
    const decoded = decodeVector(value);
    assert.equal(canonicalJson(decoded, mode), canonical, name);
    assert.equal(stateHash(decoded, { nonFinite: mode }), hash, name);
    const h1 = hex8(fnv1a(canonical));
    assert.equal(hash.slice(0, 8), h1, name);
  }
});

void test('every error vector throws StateShapeError naming the recorded path', () => {
  for (const { name, mode, value, path } of vectors.errors) {
    const decoded = decodeVector(value);
    assert.throws(
      () => stateHash(decoded, { nonFinite: mode }),
      (error) => error instanceof StateShapeError && error.path === path,
      name,
    );
  }
});

void test('legacy mode writes infinities as the strings ∞ and -∞ while the default refuses them', () => {
  const value = { up: Infinity, down: -Infinity };
  assert.equal(canonicalJson(value, 'legacy'), '{"down":"-∞","up":"∞"}');
  assert.throws(() => canonicalJson(value), StateShapeError);
});

void test('eventHash of an event window is the stateHash of the same list', () => {
  const window = [[0, { type: 'music', track: null, rate: 1, zero: 0.3 }]];
  assert.equal(eventHash(window), stateHash(window));
  assert.notEqual(eventHash(window), eventHash([]));
});

function reversedKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(reversedKeys);
  if (value === null || typeof value !== 'object') return value;
  const entries = Object.entries(value).reverse();
  return Object.fromEntries(entries.map(([k, v]) => [k, reversedKeys(v)]));
}

void test('stateHash ignores key insertion order for any JSON value (fast-check, fixed seed)', () => {
  fc.assert(
    fc.property(fc.jsonValue(), (v) => {
      assert.equal(stateHash(reversedKeys(v)), stateHash(v));
    }),
    { seed: 20261216, numRuns: 300 },
  );
});

void test('canonical JSON of any JSON value parses back to the same data (fast-check, fixed seed)', () => {
  fc.assert(
    fc.property(fc.jsonValue(), (v) => {
      const plain: unknown = JSON.parse(JSON.stringify(v));
      assert.deepEqual(JSON.parse(canonicalJson(v)), plain);
    }),
    { seed: 20261216, numRuns: 300 },
  );
});
