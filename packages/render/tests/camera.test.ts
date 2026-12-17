import assert from 'node:assert/strict';
import test from 'node:test';
import { Container } from 'pixi.js';
import { CAMERA_FEEL, Camera2D } from '../src/index.ts';
import './support/gl.ts';

const DT = 1 / 120;

/** World placement after `apply`: x, y, scale, rotation, rounded to 1e-6. */
function placed(world: Container): number[] {
  const r = (n: number) => Math.round(n * 1e6) / 1e6;
  return [r(world.x), r(world.y), r(world.scale.x), r(world.rotation)];
}

void test('a camera at rest puts the world origin where it is aimed at its zoom, with no shake or roll', () => {
  const camera = new Camera2D();
  const world = new Container();
  camera.aim(400, 300, 1.5);
  camera.tick(DT);
  camera.apply(world, 0.5);
  assert.deepEqual(placed(world), [400, 300, 1.5, 0]);
  assert.deepEqual([camera.swayX(1), camera.swayY(1)], [0, 0]);
});

void test('trauma caps at 1, decays 1.9 a second, and shakes at most trauma squared times 22 world units on screen', () => {
  const camera = new Camera2D();
  camera.aim(0, 0, 2);
  camera.shake(0.7, { s: 11 });
  camera.shake(0.7, { s: 11 });
  assert.equal(camera.trauma, 1);
  let widest = 0;
  for (let tick = 0; tick < 12; tick += 1) {
    camera.tick(DT);
    widest = Math.max(
      widest,
      Math.abs(camera.swayX(1)),
      Math.abs(camera.swayY(1)) / CAMERA_FEEL.shakeY,
    );
  }
  const trauma = 1 - 12 * DT * CAMERA_FEEL.traumaDecay;
  assert.ok(Math.abs(camera.trauma - trauma) < 1e-12);
  assert.ok(widest > 0 && widest <= CAMERA_FEEL.shake * 2);
  for (let tick = 0; tick < 120; tick += 1) camera.tick(DT);
  assert.deepEqual(
    [camera.trauma, Math.abs(camera.swayX(1)), Math.abs(camera.swayY(1))],
    [0, 0, 0],
  );
});

void test('a shake from rest draws its phases from the stream it is given: the same seed shakes the same, another seed differently', () => {
  const shook = (seed: number) => {
    const camera = new Camera2D();
    camera.aim(0, 0, 1);
    camera.shake(1, { s: seed });
    const path: number[] = [];
    for (let tick = 0; tick < 6; tick += 1) {
      camera.tick(DT);
      path.push(camera.swayX(1), camera.swayY(1));
    }
    return path;
  };
  assert.deepEqual(shook(5), shook(5));
  assert.notDeepEqual(shook(5), shook(6));
});

void test('a zoom kick caps at 0.12, scales the world by zoom times 1 plus the kick, and settles as exp(-9 t)', () => {
  const camera = new Camera2D();
  const world = new Container();
  camera.aim(10, 20, 2);
  camera.kick(0.1);
  camera.kick(0.1);
  assert.equal(camera.punch, CAMERA_FEEL.punchMax);
  camera.tick(DT);
  camera.apply(world, 1);
  const punch = 0.12 * Math.exp(-DT * 9);
  assert.equal(world.scale.x, 2 * (1 + punch));
  assert.deepEqual(placed(world).slice(0, 2), [10, 20]);
});

void test('apply places the world alpha of the way from the previous tick to the latest, so frames between the same ticks place it the same at any cadence', () => {
  const camera = new Camera2D();
  const world = new Container();
  camera.aim(0, 0, 1);
  camera.kick(0.12);
  camera.shake(0.8, { s: 3 });
  camera.tick(DT);
  camera.apply(world, 0);
  assert.equal(world.scale.x, 1.12);
  const halfway = (() => {
    camera.apply(world, 0.5);
    return placed(world);
  })();
  camera.apply(world, 1);
  camera.apply(world, 0.5);
  assert.deepEqual(placed(world), halfway);
  assert.equal(world.scale.x, 1 + (0.12 + 0.12 * Math.exp(-DT * 9)) / 2);
});

void test('reset() puts the camera back at rest: no trauma, no kick, no shake', () => {
  const camera = new Camera2D();
  const world = new Container();
  camera.aim(5, 6, 1);
  camera.shake(1, { s: 1 });
  camera.kick(0.1);
  camera.tick(DT);
  camera.reset();
  camera.apply(world, 1);
  assert.deepEqual(
    [camera.trauma, camera.punch, ...placed(world)],
    [0, 0, 5, 6, 1, 0],
  );
});
