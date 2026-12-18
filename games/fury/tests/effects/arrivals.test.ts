import assert from 'node:assert/strict';
import test from 'node:test';
import { FURY_CUES } from '../../src/audio/cues';
import { flipOver, placeEnemy } from '../../src/sim/combat/paths';
import { createFury } from '../../src/sim/sim';
import { STRIKE } from '../../src/sim/tuning';
import type { FuryState, Side } from '../../src/sim/types/types';
import { Incoming } from '../../src/view/pads';
import { marchingSheep } from '../combat/entrants';

function pad(s: FuryState, side: Side) {
  const cue = new Incoming();
  cue.read(s, side, 290);
  return cue;
}

function ahead(s: FuryState) {
  return FURY_CUES.ahead?.(s, 0, 1);
}

void test('a pig tossed from the right cues the left thumb and its sound at touchdown then lights up in catching range', () => {
  const s = createFury({ seed: 11 });
  const pig = marchingSheep(s, 0.21, 1);
  pig.actor = 'biggles';
  pig.kind = 'pinata';
  flipOver(pig, 0, 0.75, STRIKE);
  assert.deepEqual(pad(s, 1).times, []);
  assert.deepEqual(pad(s, -1).times, [0.75]);
  assert.deepEqual(ahead(s), [
    { cue: 'arrival', atS: 0.75, key: 'arrival:1:750' },
  ]);
  s.time = 0.66;
  placeEnemy(pig, s.time);
  assert.equal(pad(s, -1).live, true);
  assert.equal(pad(s, 1).live, false);
});

void test('an airborne dodger and a waiting pitcher make no false click at their old beat', () => {
  const s = createFury({ seed: 11 });
  const buck = marchingSheep(s, 0.1, 1);
  buck.kind = 'dodger';
  flipOver(buck, 0, 0.5, 215);
  const chef = marchingSheep(s, 0.15, -1);
  chef.kind = 'thrower';
  chef.path = { type: 'hold', d: 240 };
  assert.deepEqual(ahead(s), []);
});

void test('a chicken pin gives no cue until the player gets a chance to kick it independently', () => {
  const s = createFury({ seed: 11 });
  const pin = marchingSheep(s, 0.3, 1);
  pin.kind = 'pinata';
  pin.actor = 'pulletPin';
  const ball = marchingSheep(s, 0.06, 1);
  ball.kind = 'pinata';
  ball.actor = 'gutterBall';
  assert.deepEqual(pad(s, 1).times, [0.06]);
  assert.deepEqual(ahead(s), [
    { cue: 'arrival', atS: 0.06, key: 'arrival:2:60' },
  ]);
  s.enemies.pop();
  assert.deepEqual(pad(s, 1).times, [0.3]);
  assert.deepEqual(ahead(s), [
    { cue: 'arrival', atS: 0.3, key: 'arrival:1:300' },
  ]);
});
