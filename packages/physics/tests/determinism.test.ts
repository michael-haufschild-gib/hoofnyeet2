import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import test from 'node:test';
import { loadPhysics } from '../src/index.ts';
import {
  box,
  busyScene,
  ground,
  OPTIONS,
  row,
  steps,
} from './support/scene.ts';

const physics = await loadPhysics();

void test('twin runs of the busy scene give equal hashes at every 30th of 300 steps, and a different impulse changes them', () => {
  const first = busyScene(physics);
  const second = busyScene(physics);
  assert.equal(first.length, 10);
  assert.deepEqual(second, first);
  assert.equal(new Set(first).size, 10);
  const nudged = busyScene(physics, 301);
  assert.deepEqual(nudged.slice(0, 1), first.slice(0, 1));
  assert.notEqual(nudged.at(-1), first.at(-1));
});

void test('a fresh process with its own WebAssembly instance hashes the busy scene exactly as this one does', () => {
  const script = new URL('./support/busy-hashes.ts', import.meta.url);
  const text = execFileSync(
    process.execPath,
    ['--import', 'tsx', script.pathname],
    { encoding: 'utf8' },
  );
  assert.deepEqual(JSON.parse(text), busyScene(physics));
});

void test('reading bodies and their contacts leaves the hash unchanged, so presenters cannot perturb a run', () => {
  const world = physics.world(OPTIONS);
  ground(world);
  const falling = world.spawn(box(0, 0));
  steps(world, 70);
  const before = world.hash();
  row(world, falling);
  world.contacts(() => undefined);
  assert.equal(world.hash(), before);
  assert.match(before, /^[0-9a-f]{8}$/);
  world.free();
});
