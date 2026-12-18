import assert from 'node:assert/strict';
import test from 'node:test';
import { knockBack, placeEnemy } from '../../src/sim/combat/paths';
import { kickable } from '../../src/sim/combat/kick';
import { DRIVE_SPAN, STEP, STRIKE } from '../../src/sim/tuning';
import type { Enemy, FuryState, Side } from '../../src/sim/types/types';
import { marchingSheep } from './entrants';
import { stageWave, venueEvents, venueTick } from './venue-run';

function from(s: FuryState, d: number, side: Side = 1) {
  return marchingSheep(s, STEP + (d - STRIKE) / 200, side);
}

function glove(s: FuryState) {
  const glove = from(s, 120);
  glove.kind = 'bellows';
  glove.actor = 'gloveYeti';
  return glove;
}

void test('a Bellows wake waits for the next visible body, shoves once in its lane and never hits a second marcher', () => {
  const s = stageWave(16);
  const pump = glove(s);
  const first = from(s, 333);
  const other = from(s, 238, -1);
  const late = from(s, 444);
  const arrival = first.at;
  const far = late.at;
  const out = venueTick(s, 'R');
  assert.deepEqual(venueEvents(out), []);
  for (let i = 0; i < 52; i++) out.push(...venueTick(s));
  const gusts = venueEvents(out);
  assert.deepEqual(
    gusts.map((e) => [e.action, e.source, e.uid]),
    [['shove', pump.uid, first.uid]],
  );
  assert.ok(gusts[0] && gusts[0].x <= 286 && gusts[0].x > 280);
  assert.equal(other.shove, null);
  assert.equal(late.at, far);
  assert.equal(first.at, arrival + 55 / first.v);
  assert.equal(s.wind, undefined);
});

void test('a round arriving in a Bellows wake can burst without harming its thrower', () => {
  const s = stageWave(16);
  const pump = glove(s);
  const owner = from(s, 440);
  owner.kind = 'thrower';
  const out = venueTick(s, 'R');
  for (let i = 0; i < 15; i++) venueTick(s);
  const shot = from(s, 255);
  shot.kind = 'shot';
  shot.path = { type: 'lob', span: 1, apex: 110 };
  shot.owner = owner.uid;
  out.push(...venueTick(s));
  assert.deepEqual(
    venueEvents(out).map((e) => [e.action, e.uid, e.source]),
    [['pop', shot.uid, pump.uid]],
  );
  assert.equal(s.tally.kills, 2);
  assert.equal(s.tally.hits, 1);
  assert.equal(owner.hp, 1);
  assert.equal(s.wind, undefined);
});

void test('a wake cannot linger into a boss entrance, touch an existing slide or blindside a late arrival', () => {
  for (const scenario of ['boss', 'late', 'sliding']) {
    const s = stageWave(16);
    glove(s);
    const target = from(s, scenario === 'late' ? 412 : 307);
    if (scenario === 'sliding') knockBack(target, s.time, target.at + 0.6);
    const at = target.at;
    const out = venueTick(s, 'R');
    if (scenario === 'boss') s.phase = 'boss';
    for (let i = 0; i < 90; i++) out.push(...venueTick(s));
    assert.deepEqual(venueEvents(out), [], scenario);
    assert.equal(target.at, at, scenario);
    assert.equal(s.wind, undefined, scenario);
  }
});

function press(level: number, strong: boolean) {
  const s = stageWave(level);
  s.mods.driveSpan = strong ? 1.5 : 1;
  const body = from(s, 100);
  body.hard = true;
  const out = venueTick(s, 'R');
  return { body, out, shot: s.missiles[0] };
}

void test('a tinned primary becomes a flattened projectile on the press and the range upgrade still adds its full distance', () => {
  for (const strong of [false, true]) {
    const { body, out, shot } = press(23, strong);
    const usual = press(22, strong);
    const basic = 100 + DRIVE_SPAN * (strong ? 1.5 : 1);
    assert.equal(usual.shot?.end, basic);
    assert.equal(shot?.end, basic + 90);
    assert.deepEqual(venueEvents(out), [
      {
        type: 'stage',
        action: 'press',
        uid: body.uid,
        source: body.uid,
        x: 100,
        y: 0,
        side: 1,
      },
    ]);
  }
});

function inRange(s: FuryState, e: Enemy) {
  s.mods.reach = 1;
  const normal = kickable(s, e, e.side);
  s.mods.reach = 1.25;
  const long = kickable(s, e, e.side);
  return [normal, long];
}

void test('Long Legs can actually hit residents earlier on the same phone without making unseen cargo appear', () => {
  const s = stageWave(16);
  const pump = glove(s);
  pump.at = (150 - STRIKE) / pump.v;
  placeEnemy(pump, s.time);
  assert.deepEqual(inRange(s, pump), [false, true]);
  s.meter.until = 2;
  pump.at = (320 - STRIKE) / pump.v;
  placeEnemy(pump, s.time);
  assert.deepEqual(inRange(s, pump), [false, false]);
});

void test('the last Bellows in a wave cannot leave a pending shove across the interval', () => {
  const s = stageWave(16);
  glove(s);
  const out = venueTick(s, 'R');
  assert.equal(s.phase, 'lull');
  assert.equal(s.wind, undefined);
  assert.deepEqual(venueEvents(out), []);
});
