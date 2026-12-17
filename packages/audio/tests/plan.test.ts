import assert from 'node:assert/strict';
import test from 'node:test';
import { type DeepReadonly, nextRandom, stream } from '@kiln/core';
import {
  type CueRule,
  type CueTable,
  planCue,
  type VoicePlan,
} from '../src/index.ts';

interface Ring {
  readonly combo: number;
  readonly arrivals: readonly { readonly uid: number; readonly atS: number }[];
}
type RingEvent =
  | { readonly type: 'kick'; readonly leg: 'L' | 'R' }
  | { readonly type: 'kill'; readonly big: boolean };
type RingSound = 'kick' | 'kick-2' | 'splat' | 'explosion' | 'whoosh';

const ring: DeepReadonly<Ring> = { combo: 3, arrivals: [] };
const at = { cue: 'kick', key: 'kick@12#0', whenS: 4.25 };

void test('planCue with a bare rule gives a one-shot on sfx at gain 1, rate 1, priority 1, from offset 0 at the placing given, and draws nothing', () => {
  const rng = stream(7, 'cue', 12);
  const plan = planCue({ sound: 'kick' }, undefined, ring, at, rng);
  const expected: VoicePlan<'kick'> = {
    sound: 'kick',
    cue: 'kick',
    key: 'kick@12#0',
    whenS: 4.25,
    offsetS: 0,
    bus: 'sfx',
    gain: 1,
    rate: 1,
    priority: 1,
    duck: undefined,
    max: undefined,
    gapS: undefined,
  };
  assert.deepEqual(plan, expected);
  assert.deepEqual(rng, stream(7, 'cue', 12));
});

void test('planCue draws the sound from a list, then the gain from its range, then the rate, in that order from the stream given', () => {
  const rule: CueRule<Ring, void, RingSound> = {
    sound: ['kick', 'kick-2'],
    gain: [0.5, 0.7],
    rate: [0.9, 1.1],
    bus: 'ui',
    priority: 2,
    max: 3,
    gapMs: 40,
    duck: 'hit',
  };
  const plan = planCue(rule, undefined, ring, at, stream(7, 'cue', 12));
  const draws = stream(7, 'cue', 12);
  const sound = nextRandom(draws) < 0.5 ? 'kick' : 'kick-2';
  const gain = 0.5 + 0.2 * nextRandom(draws);
  const rate = 0.9 + 0.2 * nextRandom(draws);
  assert.deepEqual(plan, {
    sound,
    cue: 'kick',
    key: 'kick@12#0',
    whenS: 4.25,
    offsetS: 0,
    bus: 'ui',
    gain,
    rate,
    priority: 2,
    duck: 'hit',
    max: 3,
    gapS: 0.04,
  });
});

void test('planCue gives the same plan for the same stream key and differing ones over 64 keys, so a replay plans the same sounds', () => {
  const rule: CueRule<Ring, void, RingSound> = {
    sound: ['kick', 'kick-2', 'splat'],
    rate: [0.8, 1.2],
  };
  const plans = (seed: number) =>
    Array.from(
      { length: 64 },
      (_, tick) =>
        planCue(rule, undefined, ring, at, stream(seed, 'cue', tick))?.rate,
    );
  assert.deepEqual(plans(7), plans(7));
  assert.equal(new Set(plans(7)).size, 64);
  const sounds = new Set(
    Array.from(
      { length: 64 },
      (_, tick) =>
        planCue(rule, undefined, ring, at, stream(7, 'cue', tick))?.sound,
    ),
  );
  assert.deepEqual(
    (['kick', 'kick-2', 'splat'] as const).map((sound) => sounds.has(sound)),
    [true, true, true],
  );
  assert.equal(sounds.size, 3);
});

void test('planCue asks a sound function with the event and state, and plans nothing when it returns null', () => {
  const rule: CueRule<Ring, Extract<RingEvent, { type: 'kill' }>, RingSound> = {
    sound: (ev, s) => (ev.big ? 'explosion' : s.combo > 5 ? 'splat' : null),
    duck: 'big',
  };
  const rng = stream(1, 'cue');
  assert.equal(
    planCue(rule, { type: 'kill', big: false }, ring, at, rng),
    null,
  );
  assert.equal(
    planCue(rule, { type: 'kill', big: true }, ring, at, rng)?.sound,
    'explosion',
  );
  assert.equal(
    planCue(rule, { type: 'kill', big: false }, { ...ring, combo: 6 }, at, rng)
      ?.sound,
    'splat',
  );
});

void test('planCue on a rule listing no sounds throws an [AGENT FIX] RangeError instead of staying silent', () => {
  assert.throws(
    () => planCue({ sound: [] }, undefined, ring, at, stream(1, 'cue')),
    {
      name: 'RangeError',
      message: /^\[AGENT FIX\]: a CueRule lists no sounds/,
    },
  );
});

void test('a CueTable types each event rule by its event and lists ahead cues by name for a window of sim time', () => {
  const table: CueTable<Ring, RingEvent, RingSound, 'arrive'> = {
    on: {
      kick: { sound: (ev) => (ev.leg === 'L' ? 'kick' : 'kick-2') },
      kill: { sound: 'splat', duck: 'hit', hapticMs: [20, 10, 20] },
    },
    named: { arrive: { sound: 'whoosh', priority: 0 } },
    ahead: (s, fromS, toS) =>
      s.arrivals
        .filter((a) => a.atS >= fromS && a.atS < toS)
        .map((a) => ({ cue: 'arrive', atS: a.atS, key: `arrive#${a.uid}` })),
  };
  const state: DeepReadonly<Ring> = {
    combo: 0,
    arrivals: [
      { uid: 4, atS: 1.02 },
      { uid: 5, atS: 1.2 },
    ],
  };
  assert.deepEqual(table.ahead?.(state, 1, 1.1), [
    { cue: 'arrive', atS: 1.02, key: 'arrive#4' },
  ]);
  const kick = table.on.kick;
  assert.equal(
    kick &&
      planCue(kick, { type: 'kick', leg: 'R' }, state, at, stream(1, 'c'))
        ?.sound,
    'kick-2',
  );
});
