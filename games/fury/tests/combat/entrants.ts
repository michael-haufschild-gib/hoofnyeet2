import assert from 'node:assert/strict';
import { CHORD_TICKS } from '../../src/sim/footwork';
import { specialReady, nextSpecial } from '../../src/sim/combat/charge';
import { furySim, type FuryAction } from '../../src/sim/def';
import { specialCost } from '../../src/sim/types/special';
import { enlist } from '../../src/sim/combat/scripts';
import type { FuryEvent, FuryState, Side } from '../../src/sim/types/types';

/** A plain charted sheep scheduled to reach the strike line at `at`. */
export function marchingSheep(s: FuryState, at: number, side: Side) {
  return enlist(s, {
    at,
    side,
    kind: 'grunt',
    actor: 'sheep',
    v: 200,
    hp: 1,
    flips: 0,
    ammo: 0,
    cloak: false,
    wait: false,
    size: 1,
    path: { type: 'march' },
    next: 0,
    owner: 0,
    crossed: false,
    count: 0,
  });
}

/** A full bank. Stage each starter once, then use actual debuts and random draws. */
export function chargedWave(uses = 0, orbitalAt?: number) {
  const s = furySim.create({ seed: 11 }, []);
  s.phase = 'wave';
  const starter = (['quake', 'dung', 'copter'] as const)[uses];
  if (starter && uses !== orbitalAt) s.tally.drawnSpecial = starter;
  if (orbitalAt !== undefined) {
    s.stop = 19;
    s.tally.orbitalAt = orbitalAt;
  }
  const price = specialCost(s.stop);
  s.tally.hits = (uses + 1) * price;
  if (uses) s.tally.lastSpecial = { atHit: uses * price, uses };
  return s;
}

/** Seed 11 gets the seventh score at 46 and the last at 197. */
export function lessonWave(level = 46) {
  const s = chargedWave();
  s.stop = level - 1;
  s.tally.hits = specialCost(s.stop);
  return s;
}

/** All the actions and cues from a single clock tick, in controller order. */
export function playButtons(s: FuryState, ...input: FuryAction[]) {
  const events: FuryEvent[] = [];
  furySim.step(s, input, events);
  return events;
}

/** Which hooves physically kicked this tick, in the order the stage saw them. */
export function kickingSides(events: readonly FuryEvent[]) {
  return events.filter((e) => e.type === 'kick').map((e) => e.side);
}

/** Tap and lift SPECIAL. On four pads the last possible partner gets priority. */
export function releaseSpecial(s: FuryState) {
  let events = playButtons(s, 'sDown', 'sUp');
  for (let step = 0; step < CHORD_TICKS && s.meter.solo; step++) {
    assert.equal(
      events.some((e) => e.type === 'special' && e.stage === 'fire'),
      false,
    );
    events = playButtons(s);
  }
  assert.equal(s.meter.solo, undefined);
  return events;
}

/** A ruined command leaves one full bank for the very next deliberate tap. */
export function checkBankedTap(s: FuryState) {
  assert.equal(specialReady(s), true);
  assert.equal(s.meter.solo, undefined);
  assert.equal(s.tally.lastSpecial, undefined);
  const expected = nextSpecial(s);
  const fresh = releaseSpecial(s);
  assert.deepEqual(
    fresh.filter((e) => e.type === 'special'),
    [{ type: 'special', stage: 'fire', id: expected }],
  );
}

/** Player-facing level and required landed kicks, independent of the sim price calculation. */
export const SPECIAL_STEPS = [
  [1, 5],
  [10, 10],
  [20, 15],
  [30, 20],
  [40, 25],
  [50, 30],
  [100, 40],
  [200, 50],
] as const;

/** A bank and a far-off live target, with all commands unlocked. */
export function commandArena(hits = specialCost(196)) {
  const s = lessonWave(197);
  s.tally.hits = hits;
  s.grid.beat = 1 / 3;
  marchingSheep(s, 30, 1);
  return s;
}
/** Launches only. A continuing show never counts for a second spend. */
export function specialFires(events: FuryEvent[]) {
  return events.filter((e) => e.type === 'special' && e.stage === 'fire');
}
/** No delayed launch is allowed between the specified inputs. */
export function advanceQuietly(s: FuryState, to: number) {
  while (s.step < to && s.phase !== 'dead')
    assert.deepEqual(specialFires(playButtons(s)), []);
}
