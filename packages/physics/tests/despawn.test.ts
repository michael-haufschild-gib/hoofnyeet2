import assert from 'node:assert/strict';
import test from 'node:test';
import { type BodyId, loadPhysics } from '../src/index.ts';
import { box, ground, ids, OPTIONS, row, steps } from './support/scene.ts';

const physics = await loadPhysics();

void test('a body despawned inside a contacts callback leaves read() at once, stays in Rapier until the next step, then is gone', () => {
  const world = physics.world(OPTIONS);
  const floor = ground(world);
  const left = world.spawn(box(-100, 0));
  const right = world.spawn(box(100, 0));
  let landed: [BodyId, BodyId][] = [];
  while (landed.length === 0) {
    world.step();
    world.contacts((a, b) => {
      landed.push([a, b]);
      world.despawn(b === floor ? a : b);
    });
  }
  assert.deepEqual(
    landed.sort(([, x], [, y]) => x - y),
    [
      [floor, left],
      [floor, right],
    ],
  );
  assert.deepEqual(ids(world), [floor]);
  const despawned = world.hash();
  landed = [];
  world.contacts((a, b) => landed.push([a, b]));
  assert.equal(landed.length, 2);
  world.step();
  assert.notEqual(world.hash(), despawned);
  assert.throws(
    () => world.impulse(left, 0, -10),
    /body 2 is not in this world: never made here, or removed by a step after its despawn/,
  );
  assert.throws(() => world.despawn(right), /body 3 is not in this world/);
  world.free();
});

void test('a despawned body takes its joints with it at the next step, and a joint to it is refused before then', () => {
  const world = physics.world(OPTIONS);
  const a = world.spawn(box(0, 0));
  const b = world.spawn(box(40, 0));
  const c = world.spawn(box(80, 0));
  const hinge = world.joint({
    a,
    b,
    kind: 'revolute',
    anchorA: [20, 0],
    anchorB: [-20, 0],
  });
  world.despawn(b);
  assert.throws(
    () =>
      world.joint({
        a: b,
        b: c,
        kind: 'fixed',
        anchorA: [0, 0],
        anchorB: [0, 0],
      }),
    /body 2 is despawned; joints need live bodies/,
  );
  world.motor(hinge, 0.5, 100, 10, 100);
  world.step();
  assert.throws(
    () => world.motor(hinge, 0.5, 100, 10, 100),
    /joint 1 is not in this world/,
  );
  assert.deepEqual(ids(world), [a, c]);
  world.free();
});

/** The y of a body's row, px; NaN when read() leaves it out. */
function yOf(world: Parameters<typeof row>[0], id: BodyId): number {
  return row(world, id)?.[2] ?? Number.NaN;
}

void test('a box resting on a despawned fixed shelf holds its place and the world its hash until the next step, then falls to the ground at y = 160', () => {
  const world = physics.world(OPTIONS);
  ground(world);
  const shelf = world.spawn({
    kind: 'fixed',
    x: 0,
    y: 0,
    angle: 0,
    layer: 'ground',
    shape: { type: 'box', w: 100, h: 20 },
  });
  const crate = world.spawn(box(0, -30));
  steps(world, 60);
  const resting = row(world, crate);
  const kept = world.hash();
  world.despawn(shelf);
  assert.equal(world.hash(), kept);
  assert.deepEqual(row(world, crate), resting);
  assert.ok(Math.abs(yOf(world, crate) + 30) < 0.01, `y ${yOf(world, crate)}`);
  world.step();
  assert.ok(yOf(world, crate) > -29.95, `y ${yOf(world, crate)}`);
  steps(world, 119);
  assert.ok(Math.abs(yOf(world, crate) - 160) < 0.5, `y ${yOf(world, crate)}`);
  world.free();
});

void test('a box hanging from a hinge on a fixed post stays at y = -60 until the post is despawned, then falls free to the ground at y = 160', () => {
  const world = physics.world(OPTIONS);
  ground(world);
  const post = world.spawn({
    kind: 'fixed',
    x: 0,
    y: -100,
    angle: 0,
    layer: 'ghost',
    shape: { type: 'box', w: 10, h: 10 },
  });
  const hung = world.spawn(box(0, -60));
  world.joint({
    a: post,
    b: hung,
    kind: 'revolute',
    anchorA: [0, 0],
    anchorB: [0, -40],
  });
  steps(world, 120);
  assert.ok(Math.abs(yOf(world, hung) + 60) < 0.5, `y ${yOf(world, hung)}`);
  world.despawn(post);
  steps(world, 120);
  assert.ok(Math.abs(yOf(world, hung) - 160) < 0.5, `y ${yOf(world, hung)}`);
  world.free();
});

void test('despawning twice before a step counts once, and a full world takes a new body right after a despawn', () => {
  const world = physics.world({ ...OPTIONS, maxBodies: 2 });
  const old = world.spawn(box(0, 0));
  world.spawn(box(50, 0));
  world.despawn(old);
  world.despawn(old);
  const fresh = world.spawn(box(100, 0));
  assert.throws(() => world.spawn(box(150, 0)), /holds maxBodies \(2\)/);
  world.step();
  assert.deepEqual(ids(world), [2, fresh]);
  world.free();
});

void test('despawns are applied in spawn order, so worlds despawning the same bodies in either call order hash alike', () => {
  const hashes = [false, true].map((reversed) => {
    const world = physics.world(OPTIONS);
    ground(world);
    const pile = [0, 1, 2, 3, 4].map((i) => world.spawn(box(i * 45 - 90, 0)));
    steps(world, 30);
    const doomed = [pile[1], pile[3]].flatMap((id) =>
      id === undefined ? [] : [id],
    );
    for (const id of reversed ? doomed.reverse() : doomed) world.despawn(id);
    world.spawn(box(0, -200));
    steps(world, 60);
    const hash = world.hash();
    world.free();
    return hash;
  });
  assert.equal(hashes[1], hashes[0]);
});
