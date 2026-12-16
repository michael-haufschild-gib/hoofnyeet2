import assert from 'node:assert/strict';
import test from 'node:test';
import fc from 'fast-check';
import { canonicalJson, fnv1a } from '../src/hash.ts';
import {
  eventHash,
  type NonFinite,
  random,
  StateShapeError,
  stateHash,
} from '../src/index.ts';
import { decodeVector, readFixture } from './support/vectors.ts';

/** A text and the two FNV halves recorded for it. */
type FnvVector = { text: string; h1: string; h2: string };
/** A value (in tagged JSON), its canonical text and its hash. */
type HashVector = { name: string; mode: NonFinite; value: unknown } & {
  canonical: string;
  hash: string;
};
/** A value that must be refused, and where. */
type ErrorVector = { name: string; mode: NonFinite; value: unknown } & {
  path: string;
};

const fixture = readFixture('hash-vectors.json') as {
  fnv: FnvVector[];
  hashes: HashVector[];
  errors: ErrorVector[];
};
const SEED = { seed: 20261216 };

/** A uint32 as eight lowercase hex digits. */
function hex(n: number): string {
  return n.toString(16).padStart(8, '0');
}

/** The path stateHash refuses `value` at, or 'accepted'. */
function refusal(value: unknown, mode: NonFinite = 'throw'): string {
  try {
    stateHash(value, { nonFinite: mode });
    return 'accepted';
  } catch (error) {
    if (!(error instanceof StateShapeError)) throw error;
    assert.ok(error.message.startsWith(`[AGENT FIX]: ${error.path} is `));
    return error.path;
  }
}

void test('fnv1a reproduces both recorded halves of all seven texts, the second seeded from the first xor 0x9e3779b9', () => {
  const halves = fixture.fnv.map(({ text }) => {
    const h1 = fnv1a(text);
    return { text, h1: hex(h1), h2: hex(fnv1a(text, (h1 ^ 0x9e3779b9) >>> 0)) };
  });
  assert.equal(halves.length, 7);
  assert.deepEqual(halves, fixture.fnv);
});

void test('every hash vector yields its recorded canonical JSON and its recorded sixteen-digit hash', () => {
  const replayed = fixture.hashes.map((vector) => {
    const value = decodeVector(vector.value);
    return {
      ...vector,
      canonical: canonicalJson(value, vector.mode),
      hash: stateHash(value, { nonFinite: vector.mode }),
    };
  });
  assert.equal(replayed.length, 12);
  assert.deepEqual(replayed, fixture.hashes);
});

void test('every error vector throws StateShapeError naming the recorded path in its AGENT FIX message', () => {
  const paths = fixture.errors.map(({ value, mode }) =>
    refusal(decodeVector(value), mode),
  );
  assert.equal(paths.length, 11);
  assert.deepEqual(
    paths,
    fixture.errors.map(({ path }) => path),
  );
});

void test('stateHash refuses symbols, bigints, cycles, typed arrays and nested class instances at their exact paths', () => {
  const loop: { a: { back?: unknown } } = { a: {} };
  loop.a.back = loop;
  const list: unknown[] = [1];
  list.push([list]);
  const holey: number[] = [];
  holey[0] = 1;
  holey[2] = 3;
  const cases: [value: unknown, path: string][] = [
    [{ tag: Symbol('x') }, '$.tag'],
    [[1, 2n], '$[1]'],
    [loop, '$.a.back'],
    [list, '$[1][0]'],
    [holey, '$[1]'],
    [{ foes: [{ hp: 1 }, { at: new Uint8Array(2) }] }, '$.foes[1].at'],
    [{ 'x-y': { 0: new (class Foe {})() } }, '$["x-y"]["0"]'],
  ];
  assert.deepEqual(
    cases.map(([value]) => refusal(value)),
    cases.map(([, path]) => path),
  );
  assert.throws(() => stateHash(new Map()), /\$ is a Map/);
  assert.throws(() => stateHash(holey), /\$\[1\] is an array hole/);
});

void test('legacy mode accepts only infinities, as ∞ strings, while NaN, Set and functions still throw', () => {
  assert.deepEqual(
    [{ n: Number.NaN }, { m: new Set([1]) }, [() => 1]].map((v) =>
      refusal(v, 'legacy'),
    ),
    ['$.n', '$.m', '$[0]'],
  );
  assert.equal(
    canonicalJson([Number.POSITIVE_INFINITY, -1 / 0], 'legacy'),
    '["∞","-∞"]',
  );
  assert.equal(refusal([Number.NEGATIVE_INFINITY]), '$[0]');
});

void test('a shared object that appears twice is data, not a cycle, and a null-prototype object hashes like a literal', () => {
  const shared = { hp: 3 };
  assert.equal(
    canonicalJson({ a: shared, b: shared }),
    '{"a":{"hp":3},"b":{"hp":3}}',
  );
  const bare: Record<string, number> = Object.create(null);
  bare.z = 1;
  bare.a = 2;
  assert.equal(stateHash(bare), stateHash({ a: 2, z: 1 }));
});

void test('eventHash equals stateHash of the same window and honours the legacy infinity mode', () => {
  const ticks = [
    [0, { type: 'music', track: null, rate: 1, zero: 0.3 }],
    [120, { type: 'mend', at: Number.POSITIVE_INFINITY }],
  ];
  const legacy = { nonFinite: 'legacy' } as const;
  assert.equal(eventHash(ticks, legacy), stateHash(ticks, legacy));
  assert.equal(eventHash(ticks.slice(0, 1)), stateHash(ticks.slice(0, 1)));
  assert.notEqual(eventHash([]), eventHash(ticks, legacy));
  assert.throws(() => eventHash(ticks), StateShapeError);
});

/** `value` rebuilt with each object's keys inserted in a seeded random order. */
function shuffledKeys(value: unknown, draw: () => number): unknown {
  if (Array.isArray(value))
    return value.map((item) => shuffledKeys(item, draw));
  if (typeof value !== 'object' || value === null) return value;
  const keys = Object.keys(value);
  for (let i = keys.length - 1; i > 0; i -= 1) {
    const j = Math.floor(draw() * (i + 1));
    [keys[i], keys[j]] = [keys[j] ?? '', keys[i] ?? ''];
  }
  const out: Record<string, unknown> = {};
  for (const key of keys)
    out[key] = shuffledKeys(Reflect.get(value, key), draw);
  return out;
}

void test('any JSON value hashes the same whatever order its keys were inserted in (fast-check, fixed seed)', () => {
  fc.assert(
    fc.property(fc.jsonValue(), fc.nat(), (v, seed) => {
      assert.equal(stateHash(shuffledKeys(v, random(seed))), stateHash(v));
    }),
    { ...SEED, numRuns: 300 },
  );
});

void test('canonical JSON is idempotent, parses back to the JSON.stringify data and hashes distinct texts apart (fast-check)', () => {
  const byHash = new Map<string, string>();
  fc.assert(
    fc.property(fc.jsonValue(), (v) => {
      const text = canonicalJson(v);
      assert.deepEqual(JSON.parse(text), JSON.parse(JSON.stringify(v)));
      assert.equal(canonicalJson(JSON.parse(text)), text);
      const hash = stateHash(v);
      assert.equal(byHash.get(hash) ?? text, text);
      byHash.set(hash, text);
    }),
    { ...SEED, numRuns: 1000 },
  );
});
