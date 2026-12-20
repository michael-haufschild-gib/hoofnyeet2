import assert from 'node:assert/strict';
import test from 'node:test';
import { Applier, Mixer, planCue } from '../../../../packages/audio/src/index';
import { stream } from '../../../../packages/core/src/index';
import { HOST_VOICES } from '../../../../packages/host/src/index';
import {
  FakeAudioBuffer,
  FakeAudioContext,
  FakeFrames,
} from '../../../../packages/testkit/src/index';
import { FURY_CUES, type FuryCue } from '../../src/audio/cues';
import { createFury } from '../../src/sim/sim';
import type { FuryEvent } from '../../src/sim/types/types';

type Attack = Extract<FuryEvent, { type: 'armed' | 'special' }>;

/** Decoded lengths of the impacts and multikill tails on the Reef. */
const LENGTHS = {
  kick: 0.65,
  explosion: 1.8,
  splat: 0.9,
  squish: 1.12,
  piano: 2,
  woodbreak: 1.1,
  'wet-baler': 2,
  metalcrash: 1.7,
  sheep: 1.25,
  coin: 0.6,
  crowd: 2.5,
  shave: 2.25,
  upgrade: 4,
  ring: 1.15,
  blackhole: 2.2,
  'organ-applause': 1.37,
  'saddle-up': 0.67,
  assquake: 1.22,
  gallop: 1.5,
  'monster-belch': 1.38,
  'meat-spin': 1.35,
};

async function reef() {
  const page = new FakeFrames(1000);
  const context = new FakeAudioContext({ page, autoplay: 'allowed' });
  await context.settle();
  const sounds = new Map(
    Object.entries(LENGTHS).map(
      ([name, seconds]) =>
        [
          name,
          new FakeAudioBuffer(1, Math.round(seconds * 48000), 48000),
        ] as const,
    ),
  );
  const mix = new Applier(
    context,
    new Mixer(context),
    (sound) => sounds.get(sound) ?? null,
    HOST_VOICES,
  );
  const s = createFury({ seed: 3 });
  const rng = stream(3, 'reef', 18);
  let index = 0;
  const { special, armed } = FURY_CUES.on;
  if (!special || !armed) throw new Error('missing attack cues');
  return (ms: number, cue: FuryCue | Attack) => {
    page.frame(ms + 1000);
    context.finish();
    const name = typeof cue === 'string' ? cue : cue.type;
    const at = { cue: name, key: String(index++), whenS: 0 };
    const plan =
      typeof cue === 'string'
        ? planCue(FURY_CUES.named[cue], undefined, s, at, rng)
        : cue.type === 'armed'
          ? planCue(armed, cue, s, at, rng)
          : planCue(special, cue, s, at, rng);
    if (!plan) throw new Error('missing ' + name);
    return mix.play(plan);
  };
}

void test('twelve kicks per second still land under a rolling chain of Reef blasts, including the final Perfect', async () => {
  const sound = await reef();
  const kicks = [];
  for (let i = 0; i < 20; i += 1) {
    const ms = Math.round((1000 * i) / 12);
    if (i % 2 === 0) sound(ms, 'blast');
    if (i % 3 === 0) sound(ms, 'smack');
    kicks.push(sound(ms, 'kick-good'));
  }
  assert.deepEqual(kicks, Array(20).fill('started'));
  assert.equal(sound(1667, 'kick-perfect'), 'started');
});

void test('a rolling chain sounds once per blast group without holding the music down, while damage still ducks the score', async () => {
  const sound = await reef();
  assert.deepEqual(
    [0, 42, 75, 130].map((at) => sound(at, 'blast')),
    ['started', 'gap', 'gap', 'started'],
  );
  assert.equal(FURY_CUES.named.blast.duck, undefined);
  assert.equal(FURY_CUES.named.hurt.duck, 'big');
});

void test('the level 24 vortex, back-to-back specials and two Jackhammers leave space for the next hoof', async () => {
  const sound = await reef();
  const rush: readonly [number, FuryCue | Attack][] = [
    [0, 'scissor-shave'],
    [0, 'blast'],
    [466, { type: 'armed', weapon: 'vortex' }],
    [516, 'vortex-open'],
    [675, 'riverdance-applause'],
    [983, { type: 'special', stage: 'ready', id: 'quake' }],
    [991, { type: 'special', stage: 'fire', id: 'quake' }],
    [1333, 'jackhammer-gallop'],
    [1333, 'jackhammer-wood'],
    [1500, 'kick-perfect'],
    [1575, 'kick-good'],
    [1650, 'kick-perfect'],
    [1650, 'jackhammer-gallop'],
    [1650, 'jackhammer-wood'],
    [1666, 'vortex-belch'],
    [1691, { type: 'special', stage: 'ready', id: 'copter' }],
    [1700, { type: 'special', stage: 'fire', id: 'copter' }],
    [1725, 'kick-good'],
  ];
  const played = rush.map(([ms, cue]) => sound(ms, cue));
  assert.deepEqual(played, Array(rush.length).fill('started'));
});

void test('a simultaneous piano stampede shares its attack but the next crash plays, with room for the hoof and the crowd', async () => {
  const sound = await reef();
  const crashes = [];
  for (let i = 0; i < 12; i += 1) {
    crashes.push(sound(0, 'rain-piano'));
    sound(0, 'rain-wood');
    sound(0, 'chipper-wet');
    sound(0, 'chipper-squish');
    sound(0, 'kill-splat');
  }
  assert.deepEqual(crashes, ['started', ...Array(11).fill('gap')]);
  assert.equal(sound(90, 'rain-piano'), 'started');
  assert.equal(sound(90, 'kick-perfect'), 'started');
  assert.equal(sound(90, 'boss-cheer'), 'started');
});

void test('a final special, piano and bounced shot leave the knockout clear and the next fight gets all three sounds back', () => {
  const s = createFury({ seed: 7 });
  s.phase = 'boss';
  const { special, piano, flip } = FURY_CUES.on;
  if (!special || !piano || !flip) throw new Error('Missing combat cues');
  const sound = () => {
    const at = { cue: 'field', key: 'last', whenS: 0 };
    const draw = stream(7, 'field', 20);
    return [
      planCue(
        special,
        { type: 'special', stage: 'fire', id: 'quake' },
        s,
        at,
        draw,
      )?.sound,
      planCue(piano, { type: 'piano', side: -1 }, s, at, draw)?.sound,
      planCue(flip, { type: 'flip', uid: 2, side: 1 }, s, at, draw)?.sound,
    ];
  };
  assert.deepEqual(sound(), ['assquake', 'piano', 'boing']);
  s.phase = 'clear';
  assert.deepEqual(sound(), [undefined, undefined, undefined]);
  s.phase = 'wave';
  assert.deepEqual(sound(), ['assquake', 'piano', 'boing']);
});

void test('two boss windups on the same tick give one warning while the next tick can sound again', async () => {
  const page = new FakeFrames(1000);
  const context = new FakeAudioContext({ page, autoplay: 'allowed' });
  await context.settle();
  const warning = new FakeAudioBuffer(1, 48000, 48000);
  const mix = new Applier(
    context,
    new Mixer(context),
    () => warning,
    HOST_VOICES,
  );
  const s = createFury({ seed: 11 });
  s.phase = 'boss';
  const rule = FURY_CUES.on.windup;
  if (!rule) throw new Error('missing windup cue');
  const play = (uid: number) => {
    const at = { cue: 'windup', key: String(uid), whenS: 0 };
    const event = { type: 'windup' as const, uid, at: 1 };
    const plan = planCue(rule, event, s, at, stream(11, 'windup', uid));
    if (!plan) throw new Error('missing warning');
    return mix.play(plan);
  };
  assert.deepEqual([play(1), play(2)], ['started', 'gap']);
  assert.equal(context.started[0]?.stopAt, null);
  page.frame(1000 + 1000 / 120);
  assert.equal(play(3), 'started');
  assert.equal(context.started.length, 2);
});

void test('four same-tick mercy rebounds take one voice while a wound and the next group both sound', async () => {
  const page = new FakeFrames(1000);
  const context = new FakeAudioContext({ page, autoplay: 'allowed' });
  await context.settle();
  const clip = new FakeAudioBuffer(1, 48000, 48000);
  const mix = new Applier(context, new Mixer(context), () => clip, HOST_VOICES);
  const s = createFury({ seed: 11 });
  s.phase = 'wave';
  const rule = FURY_CUES.on.bonk;
  if (!rule) throw new Error('missing bonk');
  const play = (uid: number) => {
    const at = { cue: 'bonk', key: String(uid), whenS: 0 };
    const ev = { type: 'bonk' as const, uid, side: 1 as const };
    const plan = planCue(rule, ev, s, at, stream(11, 'bonk', uid));
    if (!plan) throw new Error('missing rebound');
    return mix.play(plan);
  };
  assert.deepEqual([1, 2, 3, 4].map(play), ['started', 'gap', 'gap', 'gap']);
  const at = { cue: 'hurt', key: 'wound', whenS: 0 };
  const hurt = planCue(
    FURY_CUES.named.hurt,
    undefined,
    s,
    at,
    stream(11, 'hurt'),
  );
  if (!hurt) throw new Error('missing hurt');
  assert.equal(mix.play(hurt), 'started');
  page.frame(1075);
  assert.equal(play(5), 'started');
  assert.equal(context.started.length, 3);
  assert.equal(context.started[1]?.stopAt, null);
});
