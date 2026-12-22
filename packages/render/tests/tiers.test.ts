import assert from 'node:assert/strict';
import test from 'node:test';
import { TexturePool } from 'pixi.js';
import {
  DEVICE_BUDGETS,
  signal,
  type ThermalState,
  type Tier,
} from '../../core/src/index.ts';
import { FakeRenderHost } from '../../testkit/src/index.ts';
import { pooledBytes } from '../src/meter.ts';
import { frames, mockTimers, openHost, outage } from './support/host.ts';

void test('govern() moves the tier down after slow frames: the drawing buffer shrinks to 0.85 of 2 device px, the texture pool empties and quality reports it', async () => {
  const { host } = await openHost();
  const tiers: number[] = [];
  host.quality.subscribe((tier) => tiers.push(tier));
  TexturePool.returnTexture(
    TexturePool.getOptimalTexture({ width: 64, height: 64 }),
  );
  assert.equal(pooledBytes(), 64 * 64 * 4);
  assert.equal(host.renderer.resolution, 2);
  let ms = frames(host, 0, 3.5, true);
  assert.deepEqual([tiers, host.renderer.resolution], [[], 2]);
  ms = frames(host, ms, 1, true);
  assert.deepEqual(
    [tiers, host.quality.get(), host.renderer.resolution],
    [[1], 1, 1.7],
  );
  assert.equal(pooledBytes(), 0);
  assert.equal(host.govern(ms + 16, true), 1);
  host.dispose();
});

void test('a tier the budget dropped is a floor: smooth frames never bring quality back above it', async () => {
  const { host } = await openHost({
    caps: { ...DEVICE_BUDGETS.desktop, gpu: 1024 },
  });
  host
    .scope('level')
    .target({ w: 64, h: 64, label: 'trail', redraw: () => undefined });
  const plan = host.fit();
  assert.equal(plan.dropTier, true);
  assert.equal(host.quality.get(), 1);
  frames(host, 0, 60, false);
  assert.equal(host.quality.get(), 1);
  host.loaded(61_000, 'resume');
  for (let i = 0; i <= 1800; i++)
    host.govern(61_000 + (i * 1000) / 120, true, 120);
  assert.equal(host.quality.get(), 1);
  host.dispose();
});

void test('the renderer and its fake forget missed slots at resume and count new misses without a load hold', async () => {
  const { host } = await openHost();
  for (const render of [host, new FakeRenderHost()]) {
    render.govern(0, true, 60);
    for (let i = 1; i <= 90; i++) render.govern((i * 1000) / 30, true, 60);
    render.loaded(3000, 'resume');
    for (let i = 1; i <= 90; i++)
      render.govern(3000 + (i * 1000) / 30, true, 60);
    assert.equal(render.quality.get(), 0);
    for (let i = 1; i <= 45; i++)
      render.govern(6000 + (i * 1000) / 30, true, 60);
    assert.equal(render.quality.get(), 1);
    render.dispose();
  }
});

void test('a restored context counts as a load: slow frames in the 3 s after it move no tier', async (t) => {
  const rig = await openHost();
  mockTimers(t);
  const { host } = rig;
  const lost = frames(host, 0, 3.9, true);
  assert.equal(host.quality.get(), 0);
  rig.at(lost / 1000);
  await outage(t, rig);
  assert.deepEqual(rig.events, ['lost', 'restored']);
  frames(host, lost, 2.9, true);
  assert.equal(host.quality.get(), 0);
  frames(host, lost + 2900, 4.5, true);
  assert.equal(host.quality.get(), 1);
  host.dispose();
});

async function device(start: ThermalState, tier: Tier = 0, saving = false) {
  const thermal = signal<ThermalState>(start);
  const powerSaving = signal(saving);
  const rig = await openHost({
    thermal,
    tier,
    powerSaving,
    cpuCopy: 'encoded',
  });
  const { host } = rig;
  const moved: Tier[] = [];
  host.quality.subscribe((value) => moved.push(value));
  let ms = 0;
  const advance = (seconds: number, calm = true) => {
    const until = ms + seconds * 1000;
    while (ms < until) {
      ms = Math.min(until, ms + 1000 / 60);
      host.govern(ms, calm, 60);
    }
    return host.quality.get();
  };
  const read = (value: ThermalState) => {
    thermal.set(value);
    return host.govern(ms, false, 60);
  };
  return {
    ...rig,
    moved,
    advance,
    read,
    thermal,
    powerSaving,
    clock: () => ms,
  };
}

void test('Battery Saver limits a cool phone on its first draw and lets critical heat take precedence', async (t) => {
  const { host, powerSaving, moved, read, advance } = await device(
    'nominal',
    1,
    true,
  );
  t.after(() => host.dispose());
  assert.deepEqual(
    [host.quality.get(), host.canvas.width, host.canvas.height],
    [2, 1120, 630],
  );
  assert.equal(advance(36), 2);
  assert.equal(read('critical'), 3);
  assert.equal(read('nominal'), 3);
  assert.equal(advance(31), 2);
  assert.equal(advance(36), 2);
  powerSaving.set(false);
  assert.equal(advance(29), 2);
  assert.equal(advance(4, false), 2);
  assert.equal(advance(0.1), 1);
  assert.deepEqual(moved, [3, 2, 1]);
});

void test('an installed phone can enter saver mode without a temperature sensor or a second render loop', async (t) => {
  const powerSaving = signal(false);
  const { host } = await openHost({ tier: 1, powerSaving, cpuCopy: 'encoded' });
  t.after(() => host.dispose());
  assert.equal(host.canvas.width, 1360);
  powerSaving.set(true);
  assert.equal(host.canvas.width, 1360);
  assert.equal(host.govern(16, false, 60), 2);
  assert.deepEqual(
    [host.canvas.width, host.canvas.height, host.renderer.resolution],
    [1120, 630, 1.4],
  );
  // Pixi divides the new integer backing dimensions by the requested density on resize.
  assert.deepEqual(
    [host.renderer.screen.width, host.renderer.screen.height],
    [1120 / 1.4, 630 / 1.4],
  );
});

void test('an installed player already reporting serious pressure starts with a smaller canvas at the same CSS size', async (t) => {
  const { host, moved, read, thermal, advance } = await device('serious', 1);
  t.after(() => host.dispose());
  assert.deepEqual(
    [host.quality.get(), host.canvas.width, host.renderer.resolution],
    [2, 1120, 1.4],
  );
  assert.deepEqual(
    [host.renderer.screen.width, host.renderer.screen.height],
    [800, 450],
  );
  thermal.set('critical');
  assert.equal(host.quality.get(), 2);
  assert.equal(advance(0.05, false), 3);
  assert.equal(host.canvas.width, 800);
  assert.equal(read('serious'), 3);
  assert.equal(advance(35), 3);
  assert.deepEqual(moved, [3]);
});

void test('a brief warm report preserves full detail and sustained moderate heat blocks automatic promotion', async (t) => {
  const { host, advance, read, moved } = await device('nominal');
  t.after(() => host.dispose());
  assert.equal(read('moderate'), 0);
  assert.equal(advance(1.9), 0);
  assert.equal(read('fair'), 0);
  assert.equal(advance(5), 0);
  assert.equal(read('moderate'), 0);
  assert.equal(advance(2.1, false), 1);
  assert.equal(read('fair'), 1);
  assert.equal(advance(65), 1);
  assert.deepEqual(moved, [1]);
});

void test('cooling restores a single step at a quiet boundary after each thirty seconds of active presentations', async (t) => {
  const { host, advance, read, moved, clock } = await device('critical');
  t.after(() => host.dispose());
  assert.equal(read('nominal'), 3);
  assert.equal(advance(35, false), 3);
  assert.equal(advance(0.02), 2);
  assert.equal(advance(29), 2);
  assert.equal(read('serious'), 2);
  assert.equal(read('nominal'), 2);
  assert.equal(advance(28), 2);
  host.loaded(clock(), 'resume');
  assert.equal(advance(4), 2);
  assert.equal(advance(28), 1);
  assert.equal(advance(28), 1);
  assert.equal(advance(3), 0);
  assert.deepEqual(moved, [2, 1, 0]);
});

void test('a gap or temporary loss of the heat signal restarts observation before another detail increase', async (t) => {
  const { host, advance, thermal, read, clock } = await device('serious');
  t.after(() => host.dispose());
  read('nominal');
  assert.equal(advance(28), 2);
  thermal.set('unknown');
  assert.equal(host.govern(clock() + 1000, true, 60), 2);
  thermal.set('nominal');
  const next = frames(host, clock() + 1010, 5, false);
  assert.equal(host.quality.get(), 2);
  frames(host, next, 26, false);
  assert.equal(host.quality.get(), 1);
});

void test('a cooled phone still respects the permanent memory floor and both live image budgets', async (t) => {
  const { host, budget, advance, read, moved } = await device('nominal');
  t.after(() => host.dispose());
  budget.hold('test:large', 'gpu', budget.caps.gpu + 1);
  budget.use(['test:large'], 1);
  assert.equal(host.fit().dropTier, true);
  budget.release('test:large');
  assert.equal(read('serious'), 2);
  assert.equal(read('nominal'), 2);
  budget.hold('test:copy', 'imageCopies', budget.caps.imageCopies + 1);
  assert.equal(advance(32), 2);
  budget.release('test:copy');
  budget.hold('test:large', 'gpu', budget.caps.gpu + 1);
  assert.equal(advance(32), 2);
  budget.hold('test:large', 'gpu', budget.caps.gpu - 1);
  assert.equal(advance(32), 2);
  budget.release('test:large');
  assert.equal(advance(37), 1);
  assert.equal(advance(60), 1);
  assert.deepEqual(moved, [1, 2, 1]);
});

void test('a phone without thermal readings follows the ordinary governor through recovery from its initial tier', async (t) => {
  const { host, advance, moved } = await device('unknown', 1);
  t.after(() => host.dispose());
  assert.equal(advance(15), 0);
  assert.deepEqual(moved, [0]);
});

void test('returning to nominal heat while still missing the target cadence cannot raise resolution', async (t) => {
  const { host, read, moved } = await device('serious');
  t.after(() => host.dispose());
  read('nominal');
  for (let i = 1; i <= 1600; i++) host.govern(i * 20, true, 60);
  assert.deepEqual([host.quality.get(), moved], [2, []]);
  for (let i = 1; i <= 6 * 60; i++)
    host.govern(32000 + (i * 1000) / 60, true, 60);
  assert.equal(host.quality.get(), 2);
  for (let i = 1; i <= 9 * 60; i++)
    host.govern(38000 + (i * 1000) / 60, true, 60);
  assert.deepEqual(moved, [1]);
});

void test('a disconnected sensor after severe heat eases its restriction one step at a time on steady frames', async (t) => {
  const { host, read, advance, moved } = await device('critical');
  t.after(() => host.dispose());
  read('unknown');
  assert.equal(advance(29), 3);
  assert.equal(advance(4), 2);
  assert.equal(advance(30), 1);
  assert.equal(advance(30), 0);
  assert.deepEqual(moved, [2, 1, 0]);
});

void test('a stable thirty frame limit after heat cannot pass for spare capacity on a phone with automatic refresh', async (t) => {
  const { host, thermal, moved } = await device('serious');
  t.after(() => host.dispose());
  thermal.set('nominal');
  for (let i = 0; i <= 1200; i++) host.govern((i * 1000) / 30, true);
  assert.equal(host.quality.get(), 2);
  const end = frames(host, 40000, 29, false);
  assert.equal(host.quality.get(), 2);
  frames(host, end, 6, false);
  assert.deepEqual(moved, [1]);
});
