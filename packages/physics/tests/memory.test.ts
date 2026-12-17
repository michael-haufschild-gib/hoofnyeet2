import assert from 'node:assert/strict';
import test from 'node:test';
import { setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';
import {
  BODY_STRIDE,
  bodyBudget,
  type BodyId,
  loadPhysics,
  type PhysicsLoader,
} from '../src/index.ts';
import { box, ground, OPTIONS, steps } from './support/scene.ts';
import { wasm } from './support/wasm.ts';

setFlagsFromString('--expose-gc');
const collect: unknown = runInNewContext('gc');

/** The JS heap in use after a full collection, bytes. */
function heapUsed(): number {
  if (typeof collect === 'function') Reflect.apply(collect, undefined, []);
  return process.memoryUsage().heapUsed;
}

/**
 * Loads Rapier while watching WebAssembly.instantiate, and returns its
 * linear memory, which only ever grows: a leak in Rapier's heap shows as
 * growth, never as a number going back down.
 */
async function loadWatched(): Promise<{
  physics: PhysicsLoader;
  memory: { readonly buffer: ArrayBuffer };
}> {
  const native = wasm.instantiate.bind(wasm);
  let memory: { readonly buffer: ArrayBuffer } | null = null;
  wasm.instantiate = async (bytes, imports) => {
    const source = await native(bytes, imports);
    const exported = source.instance.exports.memory;
    if (exported instanceof wasm.Memory) memory = exported;
    return source;
  };
  try {
    const physics = await loadPhysics();
    if (memory === null) throw new Error('Rapier instantiated no memory');
    return { physics, memory };
  } finally {
    wasm.instantiate = native;
  }
}

const { physics, memory } = await loadWatched();
const reserved = memory.buffer.byteLength;
const out = new Float64Array(64 * BODY_STRIDE);

/** One world at the desktop budget: ground, a hinged chain, a pile; stepped, read and freed unless kept. */
function cycle(keep: boolean): void {
  const world = physics.world({
    ...OPTIONS,
    maxBodies: bodyBudget('desktop', 0),
  });
  ground(world);
  const bodies: BodyId[] = [];
  for (let i = 0; i < 63; i += 1)
    bodies.push(world.spawn(box((i % 9) * 42 - 190, -Math.floor(i / 9) * 42)));
  for (let i = 1; i < 8; i += 1) {
    const a = bodies[i - 1];
    const b = bodies[i];
    if (a !== undefined && b !== undefined)
      world.joint({
        a,
        b,
        kind: 'revolute',
        anchorA: [21, 0],
        anchorB: [-21, 0],
      });
  }
  steps(world, 10);
  world.read(out);
  world.contacts(() => undefined);
  if (!keep) world.free();
}

void test('loading reserves at least 4 MiB of WebAssembly memory once, before any world exists', () => {
  assert.ok(reserved >= 4 << 20, `reserved ${reserved} bytes`);
});

void test('1000 cycles of a 64-body world created, stepped, read and freed keep the WebAssembly and JS heaps flat', () => {
  for (let i = 0; i < 100; i += 1) cycle(false);
  const wasm = memory.buffer.byteLength;
  const js = heapUsed();
  for (let i = 0; i < 1000; i += 1) cycle(false);
  assert.equal(memory.buffer.byteLength, wasm);
  assert.equal(wasm, reserved);
  const grown = heapUsed() - js;
  assert.ok(grown < 1 << 20, `JS heap grew ${grown} bytes`);
});

void test('the same cycles without free() grow the WebAssembly memory, so the flat-heap test would see a leak', () => {
  const before = memory.buffer.byteLength;
  for (let i = 0; i < 100; i += 1) cycle(true);
  assert.ok(
    memory.buffer.byteLength > before,
    `memory stayed at ${before} bytes`,
  );
});
