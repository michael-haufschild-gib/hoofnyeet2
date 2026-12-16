import assert from 'node:assert/strict';
import test from 'node:test';
import { dmath, ease, type EaseName } from '../src/index.ts';

const NAMES = Object.keys(ease).filter(
  (name): name is EaseName => name in ease,
);
const GRID = Array.from({ length: 1001 }, (_, i) => i / 1000);
/** Each in curve, its out mirror, and how far apart rounding may set them. */
const MIRRORS: [EaseName, EaseName, number][] = [
  ['inQuad', 'outQuad', 0],
  ['inCubic', 'outCubic', 0],
  ['inSine', 'outSine', 1e-15],
];

void test('every curve is exactly 0 at 0 and exactly 1 at 1, and clamps progress outside [0, 1] to the ends', () => {
  assert.deepEqual(NAMES, [
    'linear',
    'inQuad',
    'outQuad',
    'inOutQuad',
    'inCubic',
    'outCubic',
    'inOutCubic',
    'inSine',
    'outSine',
    'inOutSine',
    'outBack',
    'smoothstep',
  ]);
  for (const name of NAMES) {
    const curve = ease[name];
    assert.equal(curve(0), 0, name);
    assert.equal(curve(1), 1, name);
    assert.equal(curve(-3), 0, name);
    assert.equal(curve(7), 1, name);
  }
});

void test('the polynomial curves hit their exact textbook values at the quarter and half points', () => {
  assert.equal(ease.inQuad(0.5), 0.25);
  assert.equal(ease.outQuad(0.5), 0.75);
  assert.equal(ease.inOutQuad(0.25), 0.125);
  assert.equal(ease.inOutQuad(0.5), 0.5);
  assert.equal(ease.inCubic(0.5), 0.125);
  assert.equal(ease.outCubic(0.5), 0.875);
  assert.equal(ease.inOutCubic(0.5), 0.5);
  assert.equal(ease.smoothstep(0.25), 0.15625);
  assert.equal(ease.smoothstep(0.5), 0.5);
  assert.equal(ease.linear(0.375), 0.375);
});

void test('every curve but outBack rises monotonically over 1001 samples, and outBack overshoots by about 10 % then settles', () => {
  for (const name of NAMES.filter((n) => n !== 'outBack')) {
    const values = GRID.map(ease[name]);
    values.forEach((value, i) => {
      assert.ok(value >= (values[i - 1] ?? 0), `${name} falls at ${i}`);
    });
  }
  const back = GRID.map(ease.outBack);
  const peak = Math.max(...back);
  assert.ok(peak > 1.09 && peak < 1.11, String(peak));
  assert.ok(back.every((v) => v >= 0));
});

void test('each out curve mirrors its in curve, and the inOut curves are point-symmetric about the middle', () => {
  for (const [into, out, slack] of MIRRORS)
    for (const k of GRID)
      assert.ok(
        Math.abs(ease[out](k) - (1 - ease[into](1 - k))) <= slack,
        `${out}(${k})`,
      );
  for (const name of [
    'inOutQuad',
    'inOutCubic',
    'inOutSine',
    'smoothstep',
  ] as const)
    for (const k of GRID)
      assert.ok(
        Math.abs(ease[name](1 - k) - (1 - ease[name](k))) <= 1e-15,
        `${name}(${k})`,
      );
});

void test('the sine curves are built on dmath, so they give the bits dmath gives in every engine', () => {
  for (const k of GRID.slice(1, -1)) {
    assert.equal(ease.outSine(k), dmath.sin((k * Math.PI) / 2));
    assert.equal(ease.inSine(k), 1 - dmath.cos((k * Math.PI) / 2));
    assert.equal(ease.inOutSine(k), (1 - dmath.cos(k * Math.PI)) / 2);
  }
  assert.equal(Object.isFrozen(ease), true);
});
