import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { channelAt } from '../../../../../packages/rig/src/index';
import { trackBeat } from '../../../src/sim/chart/music';
import { startRampage } from '../../../src/sim/combat/slay';
import { blankFury } from '../../../src/sim/fresh';
import { STEP } from '../../../src/sim/tuning';
import { chargedWave, marchingSheep } from '../../combat/entrants';
import { ponyRing } from '../pony-ring';

function pair(t: TestContext, beat: number) {
  const full = ponyRing(t);
  full.state.grid.beat = beat;
  const still = ponyRing(t, structuredClone(full.state));
  still.pony.motion = 'reduced';
  const both = [full, still];
  const tick = (at: number) => {
    for (const ring of both) {
      while (ring.state.step < at) ring.step();
      ring.draw();
    }
  };
  const neck = (key: 'y' | 'rotate') => {
    const { pony } = full;
    const c = channelAt(pony.rig, 'head', key);
    return (pony.pose.local[c] ?? 0) - (pony.rig.setup[c] ?? 0);
  };
  const tilt = (part: string) => {
    const angle = (ring: typeof full) =>
      ring.pony.view.getChildByLabel(part, true)?.rotation ?? 0;
    return angle(full) - angle(still);
  };
  return { full, still, both, tick, neck, tilt };
}

void test('Buttercup bows on the heard beat through 172 BPM and on each even beat above it, without moving the feet', (t) => {
  for (const [track, rate, stride] of [
    ['afterlife', 1, 1],
    ['farm', 1, 1],
    ['boss-act2', 1, 1],
    ['boss-act3', 1, 2],
    ['boss-act3', 1.2, 2],
  ] as const) {
    const beat = trackBeat(track, rate);
    const { full, still, tick, neck } = pair(t, beat);
    const { zero } = full.state.grid;
    for (let i = 2; i <= 8; i++) {
      tick(Math.round((zero + (i * beat * stride) / 2) / STEP));
      const sign = i % 2 ? -1 : 1;
      assert.ok(sign * neck('y') > 3.4, track + ' beat ' + (i * stride) / 2);
      assert.ok(sign * neck('rotate') > 0.02);
      const expected = still.pony.pose.local.slice();
      for (const key of ['y', 'rotate'] as const) {
        const c = channelAt(full.pony.rig, 'head', key);
        expected[c] = full.pony.pose.local[c] ?? 0;
      }
      assert.deepEqual(full.pony.pose.local, expected);
    }
  }
});

void test('the ear and mane follow the chin after the downbeat, even across dropped draws and a hold', (t) => {
  const { full, tick, neck, tilt } = pair(t, trackBeat('farm', 1));
  tick(136);
  const chin = neck('y');
  const ear = tilt('ear');
  const mane = tilt('mane');
  tick(141);
  assert.ok(neck('y') < chin && chin > 3.4);
  assert.ok(tilt('ear') < ear - 0.025 && tilt('mane') < mane - 0.01);
  const held = full.pony.pose.world.slice();
  const lock = tilt('lock');
  tick(141);
  assert.deepEqual(full.pony.pose.world, held);
  assert.equal(tilt('lock'), lock);
  tick(236);
  assert.ok(Math.abs(ear - tilt('ear')) < 0.001);
});

void test('the idle scrape lifts the hoof without stealing the downbeat from the eye at 172 BPM', (t) => {
  const { full, tick } = pair(t, trackBeat('boss-act2', 1));
  tick(155);
  const scrape = full.pony.eye?.y ?? 0;
  tick(162);
  const low = full.pony.eye?.y ?? 0;
  tick(183);
  const high = full.pony.eye?.y ?? 0;
  assert.ok(low > scrape && low - high > 7);
});

void test('ordinary kicks keep their exact poses with the mane keeping time, then Rampage takes the whole portrait', (t) => {
  const { full, still, both, tick, neck, tilt } = pair(t, trackBeat('farm', 1));
  tick(80);
  for (const ring of both) ring.step('L');
  tick(91);
  assert.deepEqual(full.pony.pose.world, still.pony.pose.world);
  assert.ok(tilt('mane') < -0.07);
  tick(121);
  assert.deepEqual(full.pony.pose.world, still.pony.pose.world);
  tick(136);
  assert.ok(neck('y') > 3.4);
  for (const ring of both) startRampage(ring.state, 9);
  tick(186);
  assert.deepEqual(full.pony.pose.world, still.pony.pose.world);
  assert.equal(tilt('mane'), 0);
});

void test('Meat Copter keeps the head and mane on its last beat and hands back the chin without a hitch', (t) => {
  const state = chargedWave(2);
  marchingSheep(state, 5, 1);
  const full = ponyRing(t, state);
  const still = ponyRing(t, structuredClone(state));
  still.pony.motion = 'reduced';
  for (const ring of [full, still]) {
    ring.step('S');
    while (ring.state.step < 156) ring.step();
    ring.draw();
    assert.equal(ring.state.meter.special?.id, 'copter');
  }
  assert.deepEqual(full.pony.pose.world, still.pony.pose.world);
  assert.equal(
    full.pony.view.getChildByLabel('mane', true)?.rotation,
    still.pony.view.getChildByLabel('mane', true)?.rotation,
  );
  for (const ring of [full, still]) {
    ring.step();
    ring.draw();
    assert.equal(ring.state.meter.special, undefined);
  }
  assert.ok(
    Math.abs((full.pony.eye?.y ?? 0) - (still.pony.eye?.y ?? 0)) < 0.25,
  );
});

void test('the uncued rehearsal grid keeps its ordinary idle without inventing a tempo for Practice', (t) => {
  const { full, still, both, tick, tilt } = pair(t, 1);
  for (const ring of both) ring.state.grid = blankFury({ seed: 1 }).grid;
  tick(120);
  assert.deepEqual(full.pony.pose.world, still.pony.pose.world);
  assert.equal(tilt('ear'), 0);
});
