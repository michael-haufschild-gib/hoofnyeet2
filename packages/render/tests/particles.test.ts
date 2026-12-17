import assert from 'node:assert/strict';
import test from 'node:test';
import { ParticleContainer, Texture } from 'pixi.js';
import { FADE_SHARE, ParticleField, TIER_PARTICLES } from '../src/index.ts';
import './support/gl.ts';

const DT = 1 / 120;
const FLOOR = 1000;

/** A field of `cap` white particles. */
function field(cap = 8): ParticleField {
  return new ParticleField(cap, [Texture.WHITE]);
}

/** The particles a container holds, as [x, y, scale, color] each, positions rounded to 1e-3 px. */
function drawn(into: ParticleContainer): number[][] {
  const r = (n: number) => Math.round(n * 1000) / 1000;
  return into.particleChildren.map((p) => [
    r(p.x),
    r(p.y),
    r(p.scaleX),
    p.color >>> 0,
  ]);
}

void test('a particle falls under gravity and drag for its life, then its slot frees, the last live particle moving into it', () => {
  const f = field();
  f.spawn({
    x: 0,
    y: 0,
    vx: 120,
    vy: 0,
    life: 1,
    size: 1,
    gravity: 240,
    drag: 0.5,
  });
  f.spawn({ x: 50, y: 0, vx: 0, vy: 0, life: 10, size: 2 });
  const into = new ParticleContainer();
  f.step(DT, FLOOR);
  f.draw(into, 1);
  const keep = 1 - 0.5 * DT;
  assert.deepEqual(drawn(into).slice(0, 2), [
    [
      Math.round(120 * keep * DT * 1000) / 1000,
      Math.round(240 * DT * keep * DT * 1000) / 1000,
      1,
      0xffffffff,
    ],
    [50, 0, 2, 0xffffffff],
  ]);
  for (let tick = 1; tick < 120; tick += 1) f.step(DT, FLOOR);
  assert.equal(f.count, 2);
  f.step(DT, FLOOR);
  assert.equal(f.count, 1);
  f.draw(into, 1);
  assert.deepEqual(drawn(into)[0]?.slice(0, 3), [50, 0, 2]);
  assert.deepEqual(drawn(into)[1]?.slice(2), [0, 0]);
});

void test('a particle that reaches the floor stops there: with bounce 0.5 it leaves at half its fall speed and keeps 60 % of its sideways speed', () => {
  const f = field();
  f.spawn({ x: 0, y: 99, vx: 100, vy: 240, life: 5, size: 1, bounce: 0.5 });
  const into = new ParticleContainer();
  f.step(DT, 100);
  f.draw(into, 1);
  assert.deepEqual(drawn(into)[0]?.slice(0, 2), [
    Math.round(60 * DT * 1000) / 1000,
    100,
  ]);
  f.step(DT, 100);
  f.draw(into, 1);
  assert.equal(drawn(into)[0]?.[1], Math.round((100 - 120 * DT) * 1000) / 1000);
});

void test('draw places particles alpha of the way from the previous tick to the latest, so any frame cadence over the same ticks draws the same', () => {
  const f = field();
  f.spawn({ x: 0, y: 0, vx: 120, vy: -60, life: 5, size: 1, spin: 6 });
  f.step(DT, FLOOR);
  const into = new ParticleContainer();
  f.draw(into, 0);
  assert.deepEqual(drawn(into)[0]?.slice(0, 2), [0, 0]);
  f.draw(into, 0.5);
  assert.deepEqual(drawn(into)[0]?.slice(0, 2), [0.5, -0.25]);
  assert.equal(into.particleChildren[0]?.rotation, Math.fround(6 * DT) * 0.5);
  f.draw(into, 1);
  assert.deepEqual(drawn(into)[0]?.slice(0, 2), [1, -0.5]);
  f.step(DT, FLOOR);
  f.step(DT, FLOOR);
  f.draw(into, 0);
  assert.deepEqual(drawn(into)[0]?.slice(0, 2), [2, -1]);
  f.draw(into, 0.5);
  assert.deepEqual(drawn(into)[0]?.slice(0, 2), [2.5, -1.25]);
});

void test('a particle carries its tint as Pixi BGR with its alpha in the top byte, fading out over the last 30 % of its life', () => {
  const f = field();
  f.spawn({
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    life: 1,
    size: 1,
    tint: 0x112233,
    alpha: 0.5,
  });
  const into = new ParticleContainer();
  f.draw(into, 1);
  assert.equal(drawn(into)[0]?.[3], (127 << 24) + 0x332211);
  const ticks = Math.round((1 - FADE_SHARE / 2) * 120);
  for (let tick = 0; tick < ticks; tick += 1) f.step(DT, FLOOR);
  f.draw(into, 1);
  assert.equal(drawn(into)[0]?.[3], (63 << 24) + 0x332211);
});

void test('a field refuses particles past its cap, and at tier 3 past half of it; the particles alive stay alive', () => {
  const f = field(8);
  const spark = { x: 0, y: 0, vx: 0, vy: 0, life: 1, size: 1 };
  const slots = Array.from({ length: 9 }, () => f.spawn(spark));
  assert.deepEqual(slots, [0, 1, 2, 3, 4, 5, 6, 7, -1]);
  f.setTier(3);
  assert.equal(TIER_PARTICLES[3], 0.5);
  assert.equal(f.count, 8);
  f.clear();
  const halved = Array.from({ length: 5 }, () => f.spawn(spark));
  assert.deepEqual(halved, [0, 1, 2, 3, -1]);
  f.setTier(0);
  assert.equal(f.spawn(spark), 4);
});

void test('a field draws every slot into its container, free ones at scale 0 and fully transparent, so the container never grows or shrinks', () => {
  const f = field(4);
  f.spawn({ x: 3, y: 4, vx: 0, vy: 0, life: 1, size: 2 });
  const into = new ParticleContainer();
  f.draw(into, 1);
  assert.equal(into.particleChildren.length, 4);
  assert.deepEqual(drawn(into).slice(1), [
    [0, 0, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ]);
});

void test('a field is made with a cap from 1 to 65535 and at least one frame, and spawns only frames it has', () => {
  assert.throws(
    () => new ParticleField(0, [Texture.WHITE]),
    /\[AGENT FIX\]: a ParticleField cap is a whole number from 1 to 65535, not 0/,
  );
  assert.throws(
    () => new ParticleField(4, []),
    /\[AGENT FIX\]: a ParticleField draws with at least one frame texture/,
  );
  assert.throws(
    () =>
      field().spawn({ x: 0, y: 0, vx: 0, vy: 0, life: 1, size: 1, frame: 1 }),
    /\[AGENT FIX\]: particle frame 1 is not one of the field's 1 frames/,
  );
});
