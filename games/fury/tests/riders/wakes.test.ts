import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { resolveTap } from '../../src/sim/combat/kick';
import { stepMissiles } from '../../src/sim/combat/missiles';
import { DRIVE_SPEED, STEP } from '../../src/sim/tuning';
import { Litter } from '../../src/view/arena/litter';
import { FuryArt } from '../../src/view/art';
import { TIN_HAT } from '../../src/view/cast';
import { TinHats } from '../../src/view/gear/tinhats';
import { laneDepth, laneRise } from '../../src/view/players/runway';
import { DriveWakes } from '../../src/view/riders/wakes';
import { marchingSheep } from '../combat/entrants';
import { stageWave } from '../combat/venue-run';

function ring(t: TestContext) {
  const layer = new Litter().view;
  const wakes = new DriveWakes(layer);
  t.after(() => {
    wakes.clear();
    assert.equal(layer.children.length, 0);
    layer.destroy();
  });
  return { layer, wakes };
}

void test('a staggered helmet lifts and settles, then the second flying hat outlives the first by its actual launch delay', (t) => {
  const art = new FuryArt();
  const layer = new Litter().view;
  const hats = new TinHats(layer, art.get(TIN_HAT));
  t.after(() => {
    hats.clear();
    layer.destroy();
    art.dispose();
  });
  const head = {
    x: 90,
    y: -100,
    tall: 100,
    side: 1,
    lean: 0.1,
    lane: 0,
    alpha: 1,
  } as const;
  hats.hold(1, head, 0.25);
  const first = layer.getChildAt(0);
  assert.ok(first.y < -110 && first.rotation < -0.2);
  hats.hold(1, head, 1);
  assert.equal(first.y, head.y);
  assert.equal(first.rotation, head.lean);
  hats.hold(2, head, 1);
  const other = layer.getChildAt(1);
  hats.update(new Set([2]), 0.45);
  hats.update(new Set(), 0.48);
  assert.equal(first.destroyed, true);
  assert.equal(other.destroyed, false);
  assert.equal(layer.getChildAt(0), other);
  hats.update(new Set(), 0.43);
  assert.equal(other.destroyed, true);
  assert.equal(layer.children.length, 0);
});

void test('a timed drive bends up the narrow bank behind its victims and drops out on the last tick', (t) => {
  const { layer, wakes } = ring(t);
  const s = stageWave(25);
  marchingSheep(s, 0, 1);
  resolveTap(s, 1);
  const drive = s.missiles[0];
  if (!drive) assert.fail('Expected the perfect kick to launch a drive');
  wakes.update(s, s.time, 290);
  assert.equal(layer.children.length, 1);
  const iron = layer.getChildAt(0);
  assert.equal(iron.x, drive.d);
  assert.equal(iron.visible, true);
  for (let i = 0; i < 14; i++) stepMissiles(s);
  const d = drive.d + DRIVE_SPEED * STEP * 0.5;
  const depth = laneDepth(290, d);
  wakes.update(s, s.time + STEP * 0.5, 290);
  assert.equal(iron.x, d - depth);
  assert.equal(iron.y, -46 - laneRise(depth));
  assert.ok(iron.x < 290);
  assert.ok(iron.y < -46);
  for (let i = 0; i < 16; i++) stepMissiles(s);
  wakes.update(s, s.time, 290);
  assert.equal(s.missiles.length, 0);
  assert.equal(iron.visible, false);
});

void test('a shot fired back down the lane carries a wake until death but an unearned perfect leaves the lane bare', (t) => {
  const { layer, wakes } = ring(t);
  const s = stageWave(50);
  s.meter.until = 6;
  marchingSheep(s, 0.28, 1);
  resolveTap(s, 1);
  wakes.update(s, s.time, 390);
  assert.equal(s.missiles[0]?.big, false);
  assert.equal(layer.children.length, 0);
  const round = marchingSheep(s, 0, -1);
  round.kind = 'shot';
  resolveTap(s, -1);
  wakes.update(s, s.time, 390);
  const iron = layer.getChildAt(0);
  assert.equal(s.missiles[1]?.cause, 'return');
  assert.ok(iron.x < 0 && iron.scale.x < 0);
  s.phase = 'dead';
  wakes.update(s, s.time, 390);
  assert.equal(iron.visible, false);
});
