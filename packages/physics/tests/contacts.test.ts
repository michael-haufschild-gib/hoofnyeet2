import assert from 'node:assert/strict';
import test from 'node:test';
import { type BodyId, loadPhysics } from '../src/index.ts';
import { box, ground, OPTIONS } from './support/scene.ts';

const physics = await loadPhysics();

void test('a box dropped 160 px onto the ground reports one contact, at the landing step, closing at about 358 px/s', () => {
  const world = physics.world(OPTIONS);
  const floor = ground(world);
  const dropped = world.spawn(box(0, 0));
  const seen: [number, BodyId, BodyId, number][] = [];
  for (let tick = 1; tick <= 180; tick += 1) {
    world.step();
    world.contacts((a, b, speed) => seen.push([tick, a, b, speed]));
  }
  assert.equal(seen.length, 1);
  const [[tick, a, b, speed] = []] = seen;
  assert.deepEqual([a, b], [floor, dropped]);
  assert.ok(tick !== undefined && tick > 50 && tick < 58, `tick ${tick}`);
  assert.ok(
    Math.abs((speed ?? 0) - Math.sqrt(2 * 400 * 160)) < 10,
    `speed ${speed}`,
  );
  world.free();
});

void test('two boxes thrown at each other report their closing speed, the sum of both, not either one alone', () => {
  const world = physics.world({ ...OPTIONS, gravity: [0, 0] });
  const left = world.spawn({ ...box(-100, 0), vx: 120 });
  const right = world.spawn({ ...box(100, 0), vx: -80 });
  const seen: number[] = [];
  for (let tick = 0; tick < 120; tick += 1) {
    world.step();
    world.contacts((a, b, speed) => {
      assert.deepEqual(
        [a, b].sort((x, y) => x - y),
        [left, right],
      );
      seen.push(speed);
    });
  }
  assert.equal(seen.length, 1);
  assert.ok(Math.abs((seen[0] ?? 0) - 200) < 1e-3, `speed ${seen[0]}`);
  world.free();
});
