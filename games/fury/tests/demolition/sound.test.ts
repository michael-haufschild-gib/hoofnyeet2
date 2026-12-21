import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test, { type TestContext } from 'node:test';
import { BUS_LEVELS } from '../../../../packages/audio/src/index';
import {
  FakeGainNode,
  type FakeBufferSource,
} from '../../../../packages/testkit/src/index';
import { FURY_CUES, type FuryCue } from '../../src/audio/cues';
import { soundDemolition } from '../../src/audio/demolition';
import { levelSounds } from '../../src/audio/stream';
import {
  DEMOLITION_DISPLAY,
  DEMOLITION_GO,
  DEMOLITION_LIMIT,
  demolitionDamage,
  demolitionResult,
  workshopTick,
} from '../../src/sim/demolition';
import { createFury } from '../../src/sim/sim';
import { STEP } from '../../src/sim/tuning';
import { playButtons } from '../combat/entrants';
import { furySoundPage } from '../support/sound-page';

const OPENING = [
  [0, 'boss-roll'],
  [66, 'hoof-three'],
  [186, 'hoof-two'],
  [306, 'hoof-one'],
  [426, 'last-bell'],
];
const WIN = [
  [0, 'boss-boom'],
  [24, 'boss-cheer'],
  [102, 'loot-coin'],
  [215, 'judges'],
  [236, 'riverdance-applause'],
  [420, 'boss-pop'],
  [420, 'clear'],
  [480, 'travel'],
];
const TIMEOUT = [
  [0, 'last-bell'],
  [72, 'scold-laugh'],
  [215, 'judges'],
  [240, 'pony-snort'],
  [420, 'scrap-wah'],
  [480, 'travel'],
];

type Result = 'wrecked' | 'timeout';

function bill(result: Result) {
  const opening: [number, FuryCue][] = [];
  const finish: [number, FuryCue][] = [];
  const end = DEMOLITION_GO + DEMOLITION_LIMIT - 1;
  for (let tick = 0; tick < end; tick++) {
    soundDemolition(
      { play: (cue) => opening.push([tick, cue]) },
      tick,
      0,
      'playing',
    );
  }
  for (let age = 0; age < DEMOLITION_DISPLAY; age++) {
    soundDemolition(
      { play: (cue) => finish.push([age, cue]) },
      end + age,
      age,
      result,
    );
  }
  return { opening, finish };
}

void test('the garage announces three hooves and GO once, then answers the wreck and both halves of the salute on their exact ticks', () => {
  assert.deepEqual(bill('wrecked'), { opening: OPENING, finish: WIN });
});

void test('the last eligible tick can time out with a bell, a laugh and a deflated horn instead of cheering the player', () => {
  assert.deepEqual(bill('timeout'), { opening: OPENING, finish: TIMEOUT });
});

void test('every standard milestone through 200 has the complete count, crash and both exits in the incoming fight bank', () => {
  const { opening, finish } = bill('wrecked');
  const cues = [...opening, ...finish, ...bill('timeout').finish];
  for (let stop = 15; stop < 200; stop += 15) {
    const booked = levelSounds(garage(stop));
    for (const [, cue] of cues) {
      const clip = FURY_CUES.named[cue].sound;
      assert.ok(typeof clip === 'string' && booked.includes(clip), cue);
    }
  }
});

function garage(stop: number) {
  const seed = 11;
  const resume = createFury({ seed }).checkpoint;
  resume.stop = stop;
  resume.pending = 'demolition';
  return createFury({ seed, resume });
}

// Use the shipped lengths so the engine has to fit every overlapping tail.
const catalogue: {
  artifacts: { id: string; duration: number; peakDBFS: number }[];
} = JSON.parse(
  readFileSync(
    new URL('../../../../public/audio/manifest.json', import.meta.url),
    'utf8',
  ),
);

async function loadScore(
  p: Awaited<ReturnType<typeof furySoundPage>>,
  result: Result,
) {
  const ids = new Set(['office']);
  const { opening, finish } = bill(result);
  for (const [, cue] of [...opening, ...finish]) {
    const sound = FURY_CUES.named[cue].sound;
    if (typeof sound === 'string') ids.add(sound);
  }
  for (const { id, duration } of catalogue.artifacts) {
    if (!ids.has(id)) continue;
    // The fake decoder counts one frame per byte and produces no output.
    const bytes = new Uint8Array(Math.round(p.context.sampleRate * duration));
    const use = id === 'office' ? 'music' : 'effect';
    const loaded = await p.engine.sounds.decode(id, bytes, { group: id, use });
    assert.equal(loaded.ok, true);
  }
}

async function room(
  t: TestContext,
  result: Result,
  music: boolean,
  effects: boolean,
) {
  const p = await furySoundPage(t, { autoplay: 'allowed' });
  t.after(() => p.engine.dispose());
  const s = garage(15);
  const sting = result === 'wrecked' ? 'win' : 'lose';
  await loadScore(p, result);
  await p.audio.prepareLevel(levelSounds(s));
  p.audio.setMix({ music, effects });
  p.audio.music.demolition(s);
  return { ...p, s, sting };
}

type Room = Awaited<ReturnType<typeof room>>;

void test('a pause on two keeps each recorded countdown hoof and the GO bell on its original tick', async (t) => {
  const { audio, engine, frames, context, s, cues } = await room(
    t,
    'wrecked',
    true,
    true,
  );
  for (let tick = 0; tick <= DEMOLITION_GO; tick++) {
    if (tick > 0) playButtons(s);
    frames.frame(frames.ms + (tick ? STEP * 1000 : 0));
    context.finish();
    cues.at(s.step, s);
    soundDemolition(cues, s.step - s.levelStep, 0, 'playing');
    audio.music.follow(s.time, s.phase);
    if (tick === 186) {
      await engine.device.suspend();
      frames.frame(frames.ms + 3000);
      void engine.device.resume();
      await context.settle();
    }
  }
  const boot = engine.sounds.buffer('gumboot');
  const bell = engine.sounds.buffer('fury-bell');
  const calls = context.started.filter(
    (v) => v.buffer === boot || v.buffer === bell,
  );
  assert.deepEqual(
    calls.map((v) => [
      Math.round((v.startAt ?? -1) / STEP),
      v.buffer === bell,
      v.playbackRate.value,
    ]),
    [
      [66, false, 0.8],
      [186, false, 1],
      [306, false, 1.25],
      [426, true, 1.12],
    ],
  );
  assert.equal(context.started.filter((v) => v.loop).length, 1);
});

function cross(p: Room, result: Result) {
  const { s, audio, frames, context, cues } = p;
  const round = s.demolition;
  if (!round) assert.fail('missing garage');
  // Enter the decisive tick, then use the game's result hold and intro cue.
  const won = result === 'wrecked';
  round.ticks = won ? 1065 : DEMOLITION_LIMIT - 1;
  if (won) round.damage = demolitionDamage(round) - 1;
  s.step = DEMOLITION_GO - 1 + round.ticks;
  s.time = s.step * STEP;
  const origin = frames.ms;
  for (let i = 0; i <= DEMOLITION_DISPLAY; i++) {
    const events = won ? playButtons(s, 'L', 'R') : playButtons(s);
    frames.frame(origin + s.time * 1000);
    context.finish();
    cues.at(s.step, s);
    if (i === 0) assert.equal(demolitionResult(round), result);
    if (s.demolition) {
      const elapsed = s.step - s.levelStep;
      soundDemolition(
        cues,
        elapsed,
        workshopTick(elapsed) - round.ticks,
        demolitionResult(round),
      );
    }
    for (const e of events)
      if (e.type === 'music') audio.music.cue(e.track, e.rate, e.zero);
    audio.music.follow(s.time, s.phase);
  }
  assert.equal(s.phase, 'intro');
  return context.currentTime;
}

function route(source: FakeBufferSource) {
  const gain = source.outputs[0];
  const bus = gain?.outputs[0];
  if (!(gain instanceof FakeGainNode && bus instanceof FakeGainNode))
    assert.fail('missing voice or bus');
  return { gain: gain.gain.value, bus };
}

function voice(p: Room, id: string) {
  const hits = p.context.started.filter(
    (s) => s.buffer === p.engine.sounds.buffer(id),
  );
  assert.equal(hits.length, 1, id);
  const source = hits[0];
  if (!source) assert.fail('missing ' + id);
  return source;
}

// Even if both Office loops, the sting and the wind all peaked together,
// their scheduled levels should fit before the compressor or limiter acts.
function peakBound(p: Room) {
  let sum = 0;
  for (const source of p.context.live()) {
    const clip = catalogue.artifacts.find(
      ({ id }) => p.engine.sounds.buffer(id) === source.buffer,
    );
    const gain = source.outputs[0];
    if (!clip || !(gain instanceof FakeGainNode)) assert.fail('missing voice');
    const { bus } = route(source);
    const next = bus.outputs[0];
    const master =
      source.buffer === p.engine.sounds.buffer('wind')
        ? next
        : next?.outputs[0];
    if (!(master instanceof FakeGainNode)) assert.fail('missing master');
    const level = Math.max(
      gain.gain.value,
      ...gain.gain.events.map((e) => e.value),
    );
    sum +=
      10 ** (clip.peakDBFS / 20) * level * bus.gain.value * master.gain.value;
  }
  return sum;
}

function bridge(p: Room, at: number, music: boolean, effects: boolean) {
  const [bed, intro] = p.context.started.filter((v) => v.loop);
  if (!bed || !intro) assert.fail('missing soundtrack');
  assert.equal(bed.buffer, p.engine.sounds.buffer('office'));
  assert.equal(intro.buffer, bed.buffer);
  assert.ok(Math.abs((bed.stopAt ?? 0) - at - 0.5) < 0.001);
  assert.ok(Math.abs((intro.startAt ?? 0) - at - 0.3) < 0.001);
  assert.equal(intro.stopAt, null);
  const sting = voice(p, p.sting);
  const wind = voice(p, 'wind');
  assert.ok(Math.abs((sting.startAt ?? 0) - at + 1) < 0.001);
  assert.ok(Math.abs((wind.startAt ?? 0) - at + 0.5) < 0.001);
  assert.equal(route(sting).bus, route(intro).bus);
  assert.equal(route(sting).bus.gain.value, music ? BUS_LEVELS.music : 0);
  assert.equal(route(wind).bus.gain.value, effects ? BUS_LEVELS.sfx : 0);
  assert.equal(route(wind).gain, 0.8);
  assert.equal(route(sting).gain, p.sting === 'win' ? 1 : 0.85);
  assert.deepEqual(p.context.live(), [bed, sting, wind, intro]);
  assert.ok(peakBound(p) < 1);
  // Native Office samples first cross -60 dB at 0.520 s. Check beyond
  // the scheduled start so a fade into a silent intro cannot pass.
  const audible = 0.3 + 0.52 / intro.playbackRate.value;
  const body = p.sting === 'win' ? 2.1 : 1.55;
  assert.ok(body / sting.playbackRate.value > 1 + audible);
  assert.ok(1.3 / wind.playbackRate.value > 0.5 + audible);
  p.frames.frame(p.frames.ms + audible * 1000);
  p.context.finish();
  assert.deepEqual(p.context.live(), [sting, wind, intro]);
}

for (const result of ['wrecked', 'timeout'] as const) {
  for (const [music, effects] of [
    [true, false],
    [false, true],
    [true, true],
    [false, false],
  ] as const)
    void test(`a ${result} Trabant with music ${music} and effects ${effects} carries each enabled bus into level 16 without stealing a voice`, async (t) => {
      const p = await room(t, result, music, effects);
      const at = cross(p, result);
      const win = result === 'wrecked';
      const hit = voice(p, win ? 'explosion' : 'fury-bell');
      assert.ok(Math.abs((hit.startAt ?? 0) - at + 4.5) < 0.001);
      assert.deepEqual(
        p.haptics.pulses,
        effects && win
          ? [
              [40, 30, 40, 30, 160],
              [38, 23, 65],
            ]
          : [],
      );
      assert.equal(
        p.context.started.filter((v) => v.stopAt !== null).length,
        1,
      );
      bridge(p, at, music, effects);
    });
}
