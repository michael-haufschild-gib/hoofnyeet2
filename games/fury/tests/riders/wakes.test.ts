import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { purge } from '../../src/sim/combat/blast';
import { resolveTap } from '../../src/sim/combat/kick';
import { drivePosition, stepMissiles } from '../../src/sim/combat/missiles';
import { placeEnemy } from '../../src/sim/combat/paths';
import { DRIVE_SPEED, STEP } from '../../src/sim/tuning';
import type { FuryState, Side } from '../../src/sim/types/types';
import { Litter } from '../../src/view/arena/litter';
import { FuryArt } from '../../src/view/art';
import { TIN_HAT } from '../../src/view/cast';
import { TinHats } from '../../src/view/gear/tinhats';
import { laneDepth, laneRise } from '../../src/view/players/runway';
import { departingDrive, flyOutfield } from '../../src/view/riders/outfield';
import { DriveWakes } from '../../src/view/riders/wakes';
import { marchingSheep } from '../combat/entrants';
import { stageWave } from '../combat/venue-run';
import { sparringRing } from '../headliners/rehearsal';
import { rollingStrike, fixedThrower } from './lane';

function ring(t: TestContext) {
  const layer = new Litter().view;
  const art = new FuryArt();
  const wakes = new DriveWakes(layer, art);
  t.after(() => art.dispose());
  t.after(() => {
    wakes.clear();
    assert.equal(layer.children.length, 0);
    layer.destroy();
  });
  return { layer, wakes };
}

function returnRun(t: TestContext, side: Side) {
  const { layer, wakes } = ring(t);
  const { s } = rollingStrike(49, side === 1 ? -1 : 1);
  s.mods.rubber = true;
  for (const d of [83, 85, 90, 142]) fixedThrower(s, side, d);
  roll(s, wakes, 36);
  wakes.update(s, s.time, 290);
  return { s, wakes, iron: layer.getChildAt(0) };
}

function roll(s: FuryState, wakes: DriveWakes, ticks: number) {
  const hits: number[] = [];
  for (let i = 0; i < ticks; i++) {
    s.events.length = 0;
    s.time = ++s.step * STEP;
    stepMissiles(s);
    wakes.read(s, s.events);
    for (const event of s.events)
      if (event.type === 'bowled') hits.push(event.x);
  }
  return hits;
}

void test('the Rubber Bones shoe is full size across the lane before the first two throwers fold', (t) => {
  for (const side of [-1, 1] as const) {
    const { s, wakes, iron } = returnRun(t, side);
    assert.equal(Math.sign(iron.x), -side);
    assert.deepEqual(roll(s, wakes, 2), []);
    for (const span of [290, 510]) {
      wakes.update(s, s.time, span);
      assert.equal(iron.x, side * 72.5);
      assert.equal(iron.getChildAt(2).scale.x, 1);
      const line = iron.getChildByLabel('Rubber snap');
      if (!line || !line.visible) assert.fail('No skid across the ring');
      const depth = laneDepth(span, 372);
      const length = 300 * line.scale.x;
      const x = iron.x - side * length * Math.cos(line.rotation);
      const y = iron.y - length * Math.sin(line.rotation);
      assert.ok(Math.abs(x + side * (372 - depth)) < 0.01);
      assert.ok(Math.abs(y + 46 + laneRise(depth)) < 0.01);
    }
    assert.deepEqual(roll(s, wakes, 1), [side * 83, side * 85]);
    wakes.update(s, s.time, 290);
    assert.equal(iron.x, side * 85);
    assert.equal(iron.scale.x, side);
  }
});

void test('a missed approach draw still plants the returning iron on victim four through compression then clears it', (t) => {
  for (const side of [-1, 1] as const) {
    const { s, wakes, iron } = returnRun(t, side);
    assert.deepEqual(
      roll(s, wakes, 8),
      [83, 85, 90, 142].map((d) => d * side),
    );
    assert.equal(s.missiles.length, 0);
    wakes.update(s, s.time, 290);
    assert.equal(iron.visible, true);
    assert.equal(iron.x, side * 142);
    assert.equal(iron.scale.x, side);
    assert.equal(iron.getChildAt(2).scale.x, 1);
    assert.equal(iron.getChildByLabel('Rubber snap')?.visible, true);
    roll(s, wakes, 4);
    wakes.update(s, s.time, 490);
    assert.equal(iron.x, side * 142);
    assert.equal(iron.visible, true);
    roll(s, wakes, 3);
    wakes.update(s, s.time, 490);
    assert.equal(iron.visible, false);
  }
});

void test('a purged rebound cannot reuse its first three hits to show a fourth', (t) => {
  const { s, wakes, iron } = returnRun(t, 1);
  assert.deepEqual(roll(s, wakes, 4), [83, 85, 90]);
  wakes.update(s, s.time, 290);
  assert.equal(iron.x, 97.5);
  s.events.length = 0;
  purge(s, 'perk');
  wakes.read(s, s.events);
  wakes.update(s, s.time, 290);
  assert.equal(iron.visible, false);
});

void test('a spent drive that crosses an empty lane has no resting shoe, even at the wing', (t) => {
  const { layer, wakes } = ring(t);
  const { s } = rollingStrike(49, 1);
  s.mods.rubber = true;
  assert.deepEqual(roll(s, wakes, 72), []);
  wakes.update(s, s.time, 290);
  const iron = layer.getChildAt(0);
  assert.equal(iron.getChildByLabel('Rubber snap')?.visible, false);
  assert.equal(iron.visible, true);
  assert.deepEqual(roll(s, wakes, 1), []);
  wakes.update(s, s.time, 290);
  assert.equal(iron.visible, false);
});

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

void test('a bent wake reaches the last visible thrower while the old straight trajectory would be past it', (t) => {
  const { layer: lane, wakes } = ring(t);
  for (const side of [-1, 1] as const) {
    const { s, drive } = rollingStrike(75, side);
    const last = fixedThrower(s, side, 372);
    for (let n = 0; n < 36; n++) stepMissiles(s);
    assert.equal(drive.d, 541);
    assert.equal(
      s.events.some((e) => e.type === 'bowled'),
      false,
    );
    for (const span of [290, 417, 510]) {
      wakes.update(s, s.time + 1 / DRIVE_SPEED, span);
      const iron = lane.getChildAt(0);
      const d = laneDepth(span, 372);
      assert.ok(Math.abs(iron.x - side * (372 - d)) < 1e-5);
      assert.ok(Math.abs(iron.y + 46 + laneRise(d)) < 1e-5);
      assert.equal(iron.scale.x, side);
      assert.ok(iron.alpha > 0.35);
      assert.ok(iron.x * side < span);
    }
    stepMissiles(s);
    assert.equal(s.events.find((e) => e.type === 'bowled')?.uid, last);
    wakes.update(s, s.time, 290);
    assert.equal(lane.getChildAt(0).visible, false);
  }
});

void test('a left return meets its target inside the wing after an eight-tick draw gap', (t) => {
  const span = 290;
  const { s } = rollingStrike(95, 1);
  s.mods.rubber = true;
  for (let n = 0; n < 37 + 28; n++) stepMissiles(s);
  const m = s.missiles[0];
  if (!m || !m.bounced) throw new Error('No left return');
  const { cast, pony } = sparringRing(t, span);
  const e = marchingSheep(s, 0, -1);
  e.v = (462.89 - 371.74) / (8 * STEP);
  e.at = (462.89 - 92) / e.v;
  placeEnemy(e, s.time);
  cast.update(s, s.time, 0, span);
  const old = cast.where(e.uid);
  assert.ok(old && old.x < -span);
  for (let i = 0; i < 8; i++) {
    s.time = ++s.step * STEP;
    placeEnemy(e, s.time);
    stepMissiles(s);
  }
  const event = s.events.find(
    (hit) => hit.type === 'bowled' && hit.uid === e.uid,
  );
  if (event?.type !== 'bowled')
    throw new Error('No contact at the end of the bank');
  cast.contact(pony, s, event);
  const posed = cast.where(e.uid);
  if (!posed) throw new Error('Lost the struck fighter');
  const x = event.x + laneDepth(span, Math.abs(event.x));
  assert.ok(Math.abs(x - posed.x) < 32);
  assert.ok(posed.x > -span + 32);
});
void test('the kicked rig follows each side through a bent lane and tumbles away only after it leaves play', (t) => {
  for (const side of [-1, 1] as const) {
    const { s, drive } = rollingStrike(75, side);
    const victim = s.events.find((e) => e.type === 'kill');
    if (victim?.type !== 'kill') throw new Error('Missing drive ticket');
    assert.equal(departingDrive(s, victim), drive);
    const sprite = new Litter().view;
    sprite.x = 92 * side;
    sprite.scale.set(-side * 0.75, 1);
    t.after(() => sprite.destroy());
    const actor = { age: 0, sprite, spin: 12 * side, base: 1 };
    for (let tick = 1; tick <= 37; tick++) {
      stepMissiles(s);
      if (tick <= 6) continue;
      actor.age += STEP;
      assert.equal(flyOutfield(actor, drive, STEP, 290), false);
      if (tick <= 12) continue;
      const d = drivePosition(drive);
      const z = laneDepth(290, d);
      assert.ok(Math.abs(sprite.x - side * (d - z)) < 1e-5);
      assert.ok(Math.abs(sprite.y + 46 + laneRise(z)) < 1e-5);
      assert.equal(sprite.alpha, 1);
      assert.ok(Math.abs(sprite.scale.x / sprite.scale.y + side * 0.75) < 1e-5);
    }
    const y = sprite.y;
    actor.age += 0.06;
    assert.equal(flyOutfield(actor, drive, 0.06, 290), false);
    assert.ok(sprite.y < y - 40);
    assert.ok(sprite.alpha > 0.5 && sprite.alpha < 1);
    actor.age += 0.08;
    assert.equal(flyOutfield(actor, drive, 0.08, 290), true);
    assert.equal(sprite.alpha, 0);
  }
});

void test('an unplanted Rubber Bones return carries a tumbling bone and leaves both gold shoes in front', (t) => {
  const { layer, wakes } = ring(t);
  const s = stageWave(50);
  s.mods.rubber = true;
  s.meter.until = 9;
  const source = marchingSheep(s, 0.28, 1);
  resolveTap(s, 1);
  wakes.update(s, s.time, 290);
  assert.equal(layer.children.length, 0);
  for (let i = 0; i < 32; i++) stepMissiles(s);
  const back = s.missiles.find((m) => m.uid === source.uid);
  if (!back) throw new Error('No rubber rebound');
  assert.equal(back.bounced, true);
  assert.equal(back.big, false);
  wakes.update(s, s.time, 290);
  const marked = layer.getChildAt(0);
  const bone = marked.getChildByLabel('Rubber Bones');
  if (!bone) throw new Error('Missing returned bone');
  assert.equal(bone.visible, true);
  assert.equal(
    marked.x,
    -drivePosition(back) + laneDepth(290, drivePosition(back)),
  );
  assert.equal(marked.children.filter((c) => c.visible).length, 1);
  const rotation = bone.rotation;
  stepMissiles(s);
  wakes.update(s, s.time, 290);
  assert.notEqual(bone.rotation, rotation);
  const g = rollingStrike(50, -1);
  const h = rollingStrike(50, -1);
  s.missiles.unshift(g.drive, h.drive);
  wakes.update(s, s.time, 290);
  assert.equal(layer.children.length, 2);
  assert.equal(bone.visible, false);
  assert.equal(marked.children.filter((c) => c.visible).length, 3);
  s.phase = 'dead';
  wakes.update(s, s.time, 290);
  assert.equal(marked.visible, false);
});
