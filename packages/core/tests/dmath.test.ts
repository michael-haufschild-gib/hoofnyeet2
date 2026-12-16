import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import fc from 'fast-check';
import { dmath } from '../src/index.ts';
import { ulpDistance } from './support/ulps.ts';

const SEED = { seed: 20261216 };
const RUNS = { ...SEED, numRuns: 4000 };
const MAX_ULPS = 2;
const INF = Number.POSITIVE_INFINITY;
const finite = fc.double({ noNaN: true, noDefaultInfinity: true });

/**
 * Why got is not close enough to want, or null when it is: within MAX_ULPS,
 * and identical (Object.is) where want is NaN, ±0 or ±Infinity.
 */
function miss(got: number, want: number, what: string): string | null {
  if (want === 0 || !Number.isFinite(want))
    return Object.is(got, want) ? null : `${what}: ${got} is not ${want}`;
  const ulps = ulpDistance(got, want);
  return ulps <= MAX_ULPS
    ? null
    : `${what}: ${got} is ${ulps} ulp from ${want}`;
}

const UNARY: [
  name: 'sin' | 'cos' | 'acos' | 'exp',
  reference: (x: number) => number,
][] = [
  ['sin', Math.sin],
  ['cos', Math.cos],
  ['acos', Math.acos],
  ['exp', Math.exp],
];

const SPECIALS = [
  0,
  -0,
  INF,
  -INF,
  Number.NaN,
  1,
  -1,
  0.5,
  -0.5,
  2,
  -2,
  Math.PI,
  -Math.PI,
  Math.PI / 2,
  Math.PI / 4,
  0.7853984832763672,
  1647099,
  -1647099,
  1e22,
  6381956970095103 * 2 ** 797,
  Number.MIN_VALUE,
  -Number.MIN_VALUE,
  2 ** -1022,
  1e-300,
  1.4901161193847656e-8,
  Number.MAX_VALUE,
  -Number.MAX_VALUE,
  709.782712893384,
  709.79,
  709.7822265625,
  -708.4,
  -745.1332191019411,
  -745.2,
  0.3465735912322998,
  1.0397205352783203,
  3.725290298461914e-9,
  1 - 2 ** -53,
  -1 + 2 ** -53,
  6.938900521352129e-18,
  0.4375,
  0.6875,
  1.1875,
  2.4375,
];

void test('sin, cos, acos and exp match Math on special, edge and threshold inputs within 2 ulp, exactly at 0, ±Infinity and NaN', () => {
  for (const [name, reference] of UNARY)
    for (const x of SPECIALS)
      assert.equal(miss(dmath[name](x), reference(x), `${name}(${x})`), null);
});

void test('sin and cos stay within 2 ulp of Math for any finite double, tiny to 1.8e308 (fast-check, fixed seed)', () => {
  fc.assert(
    fc.property(finite, (x) => {
      assert.equal(miss(dmath.sin(x), Math.sin(x), `sin(${x})`), null);
      assert.equal(miss(dmath.cos(x), Math.cos(x), `cos(${x})`), null);
    }),
    RUNS,
  );
});

void test('sin and cos stay within 2 ulp of Math on the everyday domain of |x| up to 64 turns (fast-check)', () => {
  fc.assert(
    fc.property(
      fc.double({ min: -128 * Math.PI, max: 128 * Math.PI, noNaN: true }),
      (x) => {
        assert.equal(miss(dmath.sin(x), Math.sin(x), `sin(${x})`), null);
        assert.equal(miss(dmath.cos(x), Math.cos(x), `cos(${x})`), null);
      },
    ),
    RUNS,
  );
});

void test('large-argument reduction holds sin and cos within 2 ulp in every binade from 2^20 to 2^1023', () => {
  for (let e = 20; e <= 1023; e += 1)
    for (const m of [1, 1.2345678901234567, 1.5, 1.9999999999999998]) {
      const x = m * 2 ** e;
      assert.equal(miss(dmath.sin(x), Math.sin(x), `sin(${m}·2^${e})`), null);
      assert.equal(
        miss(dmath.cos(-x), Math.cos(-x), `cos(-${m}·2^${e})`),
        null,
      );
    }
});

void test('acos stays within 2 ulp of Math over the whole domain [-1, 1] (fast-check, fixed seed)', () => {
  fc.assert(
    fc.property(fc.double({ min: -1, max: 1, noNaN: true }), (x) => {
      assert.equal(miss(dmath.acos(x), Math.acos(x), `acos(${x})`), null);
    }),
    RUNS,
  );
});

void test('exp stays within 2 ulp of Math from underflow to overflow, -746 to 710 (fast-check, fixed seed)', () => {
  fc.assert(
    fc.property(fc.double({ min: -746, max: 710, noNaN: true }), (x) => {
      assert.equal(miss(dmath.exp(x), Math.exp(x), `exp(${x})`), null);
    }),
    RUNS,
  );
});

void test('atan2 matches Math exactly on every pair of signed zeros, infinities, NaN and extremes', () => {
  const edge = [
    0,
    -0,
    INF,
    -INF,
    Number.NaN,
    1,
    -1,
    2.5,
    -2.5,
    Number.MIN_VALUE,
    -Number.MIN_VALUE,
    Number.MAX_VALUE,
    -Number.MAX_VALUE,
  ];
  for (const y of edge)
    for (const x of edge)
      assert.equal(
        miss(dmath.atan2(y, x), Math.atan2(y, x), `atan2(${y}, ${x})`),
        null,
      );
});

void test('atan2 stays within 2 ulp of Math for any finite pair and for pairs in the unit box (fast-check)', () => {
  const unit = fc.double({ min: -1, max: 1, noNaN: true });
  const pairs = fc.oneof(fc.tuple(finite, finite), fc.tuple(unit, unit));
  fc.assert(
    fc.property(pairs, ([y, x]) => {
      const got = dmath.atan2(y, x);
      assert.equal(miss(got, Math.atan2(y, x), `atan2(${y}, ${x})`), null);
    }),
    { ...SEED, numRuns: 8000 },
  );
});

void test('ipow stays within 2 ulp of Math.pow for |x| up to 16 and n in ±64 while the power is a normal double (fast-check)', () => {
  fc.assert(
    fc.property(
      fc.double({ min: -16, max: 16, noNaN: true }),
      fc.integer({ min: -64, max: 64 }),
      (x, n) => {
        const want = x ** n;
        fc.pre(
          want === 0 || !Number.isFinite(want) || Math.abs(want) >= 2 ** -1022,
        );
        assert.equal(miss(dmath.ipow(x, n), want, `ipow(${x}, ${n})`), null);
      },
    ),
    RUNS,
  );
});

void test('ipow of two is exactly 2 ** n for every n from -1100 to 1100, so it can replace 2 ** n', () => {
  for (let n = -1100; n <= 1100; n += 1)
    assert.ok(Object.is(dmath.ipow(2, n), 2 ** n), `ipow(2, ${n})`);
});

void test('ipow matches Math.pow on signed zeros, infinities, NaN and overflow, and refuses fractional exponents', () => {
  const bases = [
    0,
    -0,
    INF,
    -INF,
    Number.NaN,
    1,
    -1,
    2,
    -2,
    0.5,
    Number.MAX_VALUE,
    -Number.MAX_VALUE,
    Number.MIN_VALUE,
  ];
  for (const x of bases)
    for (const n of [0, 1, -1, 2, -2, 3, -3, 1024, -1074, -1075, 2 ** 53])
      assert.equal(miss(dmath.ipow(x, n), x ** n, `ipow(${x}, ${n})`), null);
  for (const n of [0.5, -2.5, INF, Number.NaN])
    assert.ok(Number.isNaN(dmath.ipow(2, n)), `ipow(2, ${n})`);
});

void test('hypot equals V8 Math.hypot bit for bit and stays within 2 ulp for zero to five finite values (fast-check)', () => {
  fc.assert(
    fc.property(fc.array(finite, { maxLength: 5 }), (values) => {
      const want = Math.hypot(...values);
      assert.equal(
        miss(dmath.hypot(...values), want, `hypot(${values.join(', ')})`),
        null,
      );
      assert.ok(Object.is(dmath.hypot(...values), want));
    }),
    RUNS,
  );
  assert.equal(dmath.hypot(), 0);
  assert.equal(dmath.hypot(Number.NaN, -INF), INF);
  assert.ok(Number.isNaN(dmath.hypot(3, Number.NaN)));
  assert.ok(Object.is(dmath.hypot(-0, -0), 0));
});

void test('a dmath result does not depend on what dmath computed before, despite its shared scratch state (fast-check)', () => {
  const calls = (x: number, y: number) => [
    dmath.sin(x),
    dmath.cos(x),
    dmath.atan2(x, y),
    dmath.acos(x / (1 + Math.abs(x))),
    dmath.exp(x / 1e306),
    dmath.ipow(x / (1 + Math.abs(x)) + 1, 37),
    dmath.ipow(y, -3),
    dmath.hypot(x, y),
  ];
  fc.assert(
    fc.property(finite, finite, (x, y) => {
      const fresh = calls(x, y);
      calls(y * 1e300, x);
      assert.deepEqual(calls(x, y), fresh);
    }),
    { ...SEED, numRuns: 1000 },
  );
});

void test('dmath source calls no Math function but sqrt and floor and never uses **, so engines cannot disagree', () => {
  const src = new URL('../src/', import.meta.url);
  const files = [
    'dmath.ts',
    ...readdirSync(new URL('dmath/', src)).map((f) => 'dmath/' + f),
  ];
  assert.ok(files.length >= 7, files.join(', '));
  for (const file of files) {
    const code = readFileSync(new URL(file, src), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\/\/.*$/gm, '');
    const used = new Set([...code.matchAll(/\bMath\.(\w+)/g)].map((m) => m[1]));
    assert.deepEqual(
      [...used].filter((name) => name !== 'sqrt' && name !== 'floor'),
      [],
      file,
    );
    assert.equal(code.includes('**'), false, file + ' uses **');
  }
});
