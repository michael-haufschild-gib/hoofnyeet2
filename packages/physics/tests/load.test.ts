import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { loadPhysics } from '../src/index.ts';
import { wasm } from './support/wasm.ts';

/** The relative modules a source file imports statically, and the ones it imports with import(). */
function importsOf(path: URL): { statics: string[]; dynamics: string[] } {
  const text = readFileSync(path, 'utf8');
  const statics = [
    ...text.matchAll(/^(?:import|export)\s[^;]*?from\s+'([^']+)'/gm),
  ].map((m) => m[1] ?? '');
  const dynamics = [...text.matchAll(/import\('([^']+)'\)/g)].map(
    (m) => m[1] ?? '',
  );
  return { statics, dynamics };
}

void test('the entry reaches Rapier only through the import() in load.ts, so a bundle splits Rapier into a lazy chunk', () => {
  const seen = new Set<string>();
  const external = new Set<string>();
  const dynamic = new Set<string>();
  const queue = ['index.ts'];
  for (let name = queue.shift(); name !== undefined; name = queue.shift()) {
    if (seen.has(name)) continue;
    seen.add(name);
    const { statics, dynamics } = importsOf(
      new URL(`../src/${name}`, import.meta.url),
    );
    for (const spec of statics)
      if (spec.startsWith('./')) queue.push(spec.slice(2));
      else external.add(spec);
    for (const spec of dynamics) dynamic.add(`${name} -> ${spec}`);
  }
  assert.deepEqual([...seen].sort(), [
    'index.ts',
    'load.ts',
    'options.ts',
    'types.ts',
  ]);
  assert.deepEqual([...external], []);
  assert.deepEqual([...dynamic], ['load.ts -> ./world.ts']);
});

void test('loadPhysics shares one load, lets a failed WebAssembly instantiation retry, then stays loaded', async (t) => {
  const failing = t.mock.method(wasm, 'instantiate', async () => {
    throw new wasm.CompileError('Interrupted request');
  });
  const first = loadPhysics();
  assert.equal(loadPhysics(), first);
  await assert.rejects(first, /Interrupted request/);
  assert.equal(failing.mock.callCount(), 1);
  failing.mock.restore();
  const retry = loadPhysics();
  assert.notEqual(retry, first);
  const loader = await retry;
  assert.equal(loadPhysics(), retry);
  const world = loader.world({
    hz: 60,
    gravity: [0, 0],
    unitsPerMetre: 40,
    layers: { only: ['only'] },
    maxBodies: 1,
  });
  assert.match(world.hash(), /^[0-9a-f]{8}$/);
  world.free();
});
