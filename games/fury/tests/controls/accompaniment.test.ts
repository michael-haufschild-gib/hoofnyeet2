import assert from 'node:assert/strict';
import test from 'node:test';
import { AudioEngine, planCue } from '../../../../packages/audio/src/index';
import {
  createBudget,
  DEVICE_BUDGETS,
  stream,
} from '../../../../packages/core/src/index';
import { HOST_VOICES } from '../../../../packages/host/src/index';
import {
  FakeAudioContext,
  FakeFrames,
  FakeHaptics,
} from '../../../../packages/testkit/src/index';
import { FuryAudio } from '../../src/audio/audio';
import { FURY_CUES } from '../../src/audio/cues';
import { FuryCues } from '../../src/audio/player';
import {
  bossTrack,
  lapRate,
  trackBeat,
  type TrackId,
} from '../../src/sim/chart/music';
import { PERCH } from '../../src/sim/combat/blast';
import { applyFury } from '../../src/sim/def';
import { createFury, stepFury } from '../../src/sim/sim';
import { KNOCKOUT_TIME, STEP } from '../../src/sim/tuning';
import type { FuryState } from '../../src/sim/types/types';
import { bossBout } from '../combat/late-cast';
import { perfectBot } from '../support/fury-bot';

const DURATIONS = {
  marrow: 0.6,
  'frog-tom': 0.56,
  'clack-block': 0.48,
  'peanut-gallery': 0.52,
  'tooth-plink': 0.6,
};

interface Playback {
  rate?: number;
  outputLatency?: number;
  autoplay?: 'allowed' | 'gesture';
  untrimmed?: boolean;
}

async function orchestra(
  track: TrackId,
  {
    rate = 1,
    outputLatency = 0.04,
    autoplay = 'allowed',
    untrimmed,
  }: Playback = {},
) {
  const frames = new FakeFrames(1000);
  const context = new FakeAudioContext({
    page: frames,
    autoplay,
    outputLatency,
  });
  const engine = new AudioEngine({
    createContext: () => context,
    budget: createBudget(DEVICE_BUDGETS.mobile),
    voices: HOST_VOICES,
  });
  await context.settle();
  const audio = new FuryAudio(engine, { frames, haptics: new FakeHaptics() });
  const takes = { ...DURATIONS, [track]: 30 };
  for (const [id, duration] of Object.entries(takes)) {
    const take = untrimmed && id === 'marrow' ? 14_400 / 22_050 : duration;
    const bytes = new Uint8Array(Math.round(context.sampleRate * take));
    assert.equal(
      (
        await engine.sounds.decode(id, bytes, {
          group: id,
          use: id === track ? 'music' : 'effect',
        })
      ).ok,
      true,
    );
  }
  const music = audio.music;
  music.restart();
  music.cue(track, rate, 0.3);
  music.begin();
  const pulse = (s: FuryState, slot: number, lead = 0.09) => {
    s.grid = { beat: trackBeat(track, rate), zero: 0.3 };
    s.time = 0.3 + (slot * s.grid.beat) / 2 - lead;
    s.step = Math.round(s.time / STEP);
    frames.frame(1000 + s.time * 1000);
    context.finish();
    music.mark();
    music.accompany(s);
    music.accompany(s);
    return context.started.at(-1);
  };
  const heard = () =>
    context.started
      .slice(1)
      .map((source) =>
        Object.keys(DURATIONS).find(
          (id) => engine.sounds.buffer(id) === source.buffer,
        ),
      );
  return { context, audio, frames, engine, pulse, heard, music };
}

void test('the first four seconds of the farm keep the original score on its own until a connected hoof earns a reply', async () => {
  const s = createFury({ seed: 11 });
  const { music, frames, heard, context } = await orchestra('farm');
  for (let tick = 0; tick < 4 / STEP; tick++) {
    stepFury(s);
    frames.frame(1000 + s.time * 1000);
    music.accompany(s);
  }
  assert.equal(s.phase, 'wave');
  assert.deepEqual(heard(), []);
  assert.equal(context.started[0]?.loop, true);
  while (s.time < 4.9) {
    perfectBot(s, (action) => applyFury(s, action));
    stepFury(s);
    frames.frame(1000 + s.time * 1000);
    music.accompany(s);
  }
  assert.equal(s.tally.hits, 1);
  assert.deepEqual(heard(), ['marrow']);
});

void test('a perfect left or right hoof gets a different marimba answer on the next offbeat and faster laps transpose both notes with the track', async () => {
  for (const rate of [1, lapRate(48)]) {
    const s = createFury({ seed: 11 });
    s.phase = 'wave';
    s.tally.combo = 1;
    const { pulse, heard } = await orchestra('farm', { rate });
    const first = 0.3 + (9 * trackBeat('farm', rate)) / 2;
    s.pony.connectedTick = Math.round((first - 0.15) / STEP);
    s.tape = [-1];
    const left = pulse(s, 9);
    s.pony.connectedTick = Math.round(
      (first + trackBeat('farm', rate) - 0.15) / STEP,
    );
    s.tape = [-1, 1];
    const right = pulse(s, 11);
    assert.deepEqual(heard(), ['marrow', 'marrow']);
    assert.ok(left?.startAt && right?.startAt);
    assert.ok(Math.abs(left.startAt - (first - 0.04)) < 0.001);
    assert.ok(
      Math.abs(right.startAt - left.startAt - trackBeat('farm', rate)) < 0.001,
    );
    assert.ok(Math.abs((left.playbackRate.value * 295) / rate - 392) < 1);
    assert.ok(Math.abs((right.playbackRate.value * 295) / rate - 587.33) < 1);
  }
});

void test('a boss gets three solo entrance beats and a volley, then a rising drum part that yields to the final blow', async () => {
  const { s, host } = bossBout(1);
  const { pulse, heard, music, context } = await orchestra(bossTrack(1));
  for (let i = 0; i < 8; ++i) pulse(s, i);
  assert.deepEqual(heard(), []);
  for (let i = 8; i < 16; ++i) pulse(s, i);
  assert.deepEqual(heard(), ['frog-tom', 'marrow', 'clack-block']);
  host.hp = 1;
  for (let i = 16; i < 24; ++i) pulse(s, i);
  assert.deepEqual(heard().slice(3), [
    'frog-tom',
    'marrow',
    'peanut-gallery',
    'marrow',
    'marrow',
    'frog-tom',
    'tooth-plink',
  ]);
  const last = context.started.at(-1);
  assert.ok(last?.startAt && last.startAt > context.currentTime);
  music.cue(null, 1, s.time);
  assert.equal(last.stopAt, context.currentTime);
  assert.equal(context.started[0]?.loop, true);
  assert.deepEqual(context.started.filter((voice) => voice.loop).length, 1);
});

void test('turning music off silences the entire percussion part, while effects off still permits a full bar', async () => {
  const s = createFury({ seed: 11 });
  s.phase = 'wave';
  s.wave = 1;
  const { pulse, audio, heard, music } = await orchestra('farm');
  audio.setMix({ music: false, effects: true });
  for (let i = 0; i < 8; ++i) pulse(s, i);
  assert.deepEqual(heard(), []);
  audio.setMix({ music: true, effects: false });
  for (let i = 8; i < 16; ++i) pulse(s, i);
  assert.deepEqual(heard(), [
    'frog-tom',
    'peanut-gallery',
    'marrow',
    'clack-block',
  ]);
  music.hold();
  for (let i = 16; i < 24; ++i) pulse(s, i);
  assert.equal(heard().length, 4);
});

void test('a Carnival rampage dances in three, moving from D minor to A before the special takes over', async () => {
  const s = createFury({ seed: 11 });
  s.phase = 'wave';
  s.meter.until = 10;
  const { pulse, heard } = await orchestra('carnival');
  for (let i = 0; i < 6; i++) pulse(s, i);
  assert.deepEqual(heard(), [
    'frog-tom',
    'marrow',
    'marrow',
    'marrow',
    'peanut-gallery',
  ]);
  const octave = pulse(s, 6);
  assert.ok(octave && Math.abs(octave.playbackRate.value * 295 - 440) < 1);
  s.meter.special = { id: 'dung', atHit: 5, caught: [], startTick: s.step };
  for (let i = 7; i < 12; i++) pulse(s, i);
  assert.equal(heard().length, 6);
  delete s.meter.special;
  pulse(s, 12);
  assert.equal(heard().at(-1), 'frog-tom');
});

void test('Candy follows the key change at bar two and comes back to D with the loop, including on a 180 ms device', async () => {
  const s = createFury({ seed: 11 });
  s.phase = 'wave';
  s.wave = 1;
  const { pulse, heard } = await orchestra('candy', { outputLatency: 0.18 });
  for (const slot of [1, 9, 161]) {
    const note = pulse(s, slot, 0.22);
    const due = 0.3 + (slot * s.grid.beat) / 2 - 0.18;
    assert.ok(note?.startAt && Math.abs(note.startAt - due) < 0.001);
    const pitch = slot === 9 ? 311.127 : 293.665;
    assert.ok(Math.abs(note.playbackRate.value * 295 - pitch) < 0.1);
  }
  assert.deepEqual(heard(), ['marrow', 'marrow', 'marrow']);
});

void test('the last heart thuds twice, yields to the airborne nuke and stops when healed or out of combat', async () => {
  const s = createFury({ seed: 11 });
  s.phase = 'wave';
  s.pony.hearts = 1;
  const { pulse, heard } = await orchestra('office');
  for (let i = 0; i < 4; ++i) pulse(s, i);
  assert.deepEqual(heard(), ['frog-tom', 'frog-tom']);
  s.meter.detonationTick = s.step;
  for (let i = 4; i < 8; ++i) pulse(s, i);
  delete s.meter.detonationTick;
  s.pony.hearts = 2;
  for (let i = 8; i < 12; ++i) pulse(s, i);
  s.pony.hearts = 1;
  s.phase = 'clear';
  for (let i = 12; i < 16; ++i) pulse(s, i);
  assert.deepEqual(heard(), ['frog-tom', 'frog-tom']);
});

void test('a locked tab stays silent and enters on the live bar after unlock without playing the missed notes', async () => {
  const s = createFury({ seed: 11 });
  s.phase = 'wave';
  s.wave = 1;
  const { pulse, context, music, engine, heard } = await orchestra('farm', {
    autoplay: 'gesture',
  });
  for (let i = 0; i < 8; i++) pulse(s, i);
  assert.equal(context.started.length, 0);
  context.gesture(() => engine.device.unlock('pointerup'));
  await context.settle();
  music.follow(s.time);
  pulse(s, 8);
  assert.equal(context.started[0]?.loop, true);
  assert.deepEqual(heard(), ['frog-tom']);
});

void test('the rib hit skips exactly the MP3 encoder delay on an untrimmed decode and nothing on a gapless one', async () => {
  const s = createFury({ seed: 11 });
  s.phase = 'wave';
  s.wave = 1;
  for (const untrimmed of [false, true]) {
    const { pulse, heard } = await orchestra('candy', { untrimmed });
    const note = pulse(s, 1);
    assert.deepEqual(heard(), ['marrow']);
    assert.equal(note?.offset, untrimmed ? 576 / 22_050 : 0);
  }
});

void test('a wounded boss telegraphs the lunge with one pickup and leaves the contact beat to the player', async () => {
  const { s, host } = bossBout(0);
  const track = bossTrack(0);
  const { pulse, heard } = await orchestra(track);
  host.hp = 1;
  host.path = { type: 'lunge', d: PERCH, span: 0.6 };
  host.at = 0.3 + 5 * trackBeat(track, 1);
  pulse(s, 9);
  pulse(s, 10);
  assert.deepEqual(heard(), ['frog-tom']);
});

void test('the winning blow cuts a previous nuke and leaves its freeze to the hoof, breakup, loot and bell', async () => {
  const { audio, engine, context, music } = await orchestra('boss-act3');
  const heard: string[] = [];
  const cues = new FuryCues({ play: (cue) => heard.push(cue) }, audio);
  const { s } = bossBout(23);
  const at = { cue: 'nuke', key: '1', whenS: 0 };
  const rng = stream(11, 'nuke', 0);
  const nuke = planCue(FURY_CUES.named.nuke, undefined, s, at, rng);
  if (!nuke) throw new Error('No launch');
  await engine.sounds.decode('nuclear', new Uint8Array(232000), {
    group: 'nuke',
    use: 'effect',
  });
  assert.equal(engine.play(nuke), 'started');
  const fallout = context.started.at(-1);
  cues.at(1, s);
  cues.play('scissor-shave');
  s.phase = 'clear';
  s.since = s.time;
  cues.at(2, s);
  cues.play('kick-perfect');
  cues.play('blast');
  cues.play('scissor-shave');
  cues.play('boss-crack');
  music.cue(null, 1, s.time);
  assert.equal(fallout?.stopAt, context.currentTime + 0.005);
  s.time += 0.6;
  cues.at(3, s);
  cues.play('rain-piano');
  cues.play('boss-pop');
  cues.play('loot-coin');
  cues.play('last-bell');
  s.time = s.since + KNOCKOUT_TIME;
  cues.at(4, s);
  cues.play('gavel');
  assert.deepEqual(heard, [
    'scissor-shave',
    'kick-perfect',
    'boss-crack',
    'boss-pop',
    'loot-coin',
    'last-bell',
    'gavel',
  ]);
});

void test('a combo on the winning hit leaves the crowd to the delayed victory cheer', () => {
  const { s } = bossBout(1);
  const rule = FURY_CUES.on.combo;
  if (!rule) throw new Error('No combo cue');
  const at = { cue: 'combo', key: '1', whenS: 0 };
  const event = { type: 'combo', n: 10 } as const;
  const play = () => planCue(rule, event, s, at, stream(11, 'combo', 0));
  assert.equal(play()?.sound, 'crowd');
  s.phase = 'clear';
  assert.equal(play(), null);
});
