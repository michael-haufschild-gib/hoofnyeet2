import assert from 'node:assert/strict';
import test from 'node:test';
import { layerGroups } from '../src/options.ts';
import { loadPhysics, MAX_LAYERS, type WorldOptions } from '../src/index.ts';
import { box, ground, OPTIONS, row, steps } from './support/scene.ts';

const physics = await loadPhysics();

/** n layer names, layer0 to layer(n - 1), each colliding with itself. */
function layers(n: number): Record<string, string[]> {
  return Object.fromEntries(
    Array.from({ length: n }, (_, i) => [`layer${i}`, [`layer${i}`]]),
  );
}

void test('a world takes MAX_LAYERS = 16 named layers and refuses a 17th, since InteractionGroups hold 16 bits', () => {
  assert.equal(MAX_LAYERS, 16);
  const world = physics.world({ ...OPTIONS, layers: layers(16) });
  world.free();
  assert.throws(
    () => physics.world({ ...OPTIONS, layers: layers(17) }),
    /a world has 1 to 16 layers \(Rapier's InteractionGroups hold 16 bits\), not 17/,
  );
  assert.throws(() => physics.world({ ...OPTIONS, layers: {} }), /not 0/);
});

void test('a layer listing a name that is not a layer is refused with the names that are', () => {
  const stray: WorldOptions<string> = {
    ...OPTIONS,
    layers: { body: ['body', 'debris'], ground: [] },
  };
  assert.throws(
    () => physics.world(stray),
    /layer body lists debris, which is not a layer; the layers are body, ground/,
  );
});

void test('layer groups put membership bit i in the high 16 bits and every layer either side lists in the low 16', () => {
  const groups = layerGroups({
    pony: ['ground'],
    ground: [],
    ghost: [],
    self: ['self'],
  });
  assert.deepEqual(Object.fromEntries(groups), {
    pony: 0x0001_0002,
    ground: 0x0002_0001,
    ghost: 0x0004_0000,
    self: 0x0008_0008,
  });
  assert.equal(layerGroups(layers(16)).get('layer15'), 0x8000_8000);
});

void test('a body on a layer nothing lists falls through the ground, while one listed by one side only lands on it', () => {
  const world = physics.world(OPTIONS);
  ground(world);
  const ghost = world.spawn({ ...box(-100, 0), layer: 'ghost' });
  const lands = world.spawn(box(100, 0));
  steps(world, 120);
  assert.ok(
    (row(world, ghost)?.[2] ?? 0) > 600,
    'the ghost fell past the slab',
  );
  assert.ok(
    Math.abs((row(world, lands)?.[2] ?? 0) - 160) < 0.5,
    'the box rests on top',
  );
  world.free();
});
