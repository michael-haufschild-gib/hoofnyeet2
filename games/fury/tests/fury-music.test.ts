import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AudioEngine,
  createAudioClock,
  musicLead,
} from '../../../packages/audio/src/index';
import {
  createBudget,
  DEVICE_BUDGETS,
  Runner,
} from '../../../packages/core/src/index';
import {
  FakeAudioContext,
  FakeFrames,
  FakeHaptics,
} from '../../../packages/testkit/src/index';
import { FuryAudio } from '../src/audio/audio';
import { furySim } from '../src/sim/def';
import type { FuryEvent } from '../src/sim/types/types';
import { FURY_TRACKS } from '../src/audio/music';

const FARM = FURY_TRACKS.farm;

/** Seconds farm decodes to with its LAME tag honoured (Chromium, Firefox) and ignored (WebKit). */
const DECODED = {
  gapless: FARM.samples / FARM.rate,
  blind: (FARM.delaySamples + FARM.samples + FARM.paddingSamples) / FARM.rate,
} as const;

/** The sim time each level's track is cued to land its first beat on: createFury's 0.3 s count-in. */
const ZERO = 0.3;

/**
 * Fury's sound on a page whose audio runs, its output 40 ms from the ear,
 * with the host's run clock over the same device as LiveRun makes it, and
 * farm decoded `decodedS` long (null: not yet).
 */
async function page(decodedS: number | null) {
  const frames = new FakeFrames(1000);
  const context = new FakeAudioContext({
    page: frames,
    autoplay: 'allowed',
    outputLatency: 0.04,
  });
  const engine = new AudioEngine({
    createContext: () => context,
    budget: createBudget(DEVICE_BUDGETS.desktop),
    voices: { music: 2, sfx: 16, ui: 4 },
  });
  await context.settle();
  const audio = new FuryAudio(engine, { frames, haptics: new FakeHaptics() });
  const host = createAudioClock(engine.device, frames);
  const decode = (seconds: number) =>
    engine.sounds.decode(
      'farm',
      new Uint8Array(Math.round(seconds * context.sampleRate)),
      { group: 'fury:track:farm', use: 'music' },
    );
  if (decodedS !== null) assert.equal((await decode(decodedS)).ok, true);
  return { frames, context, engine, audio, host, decode };
}

type Page = Awaited<ReturnType<typeof page>>;

/** A level's tick 0 as FuryScene and the host's FramePump stage it, in one task: farm cued at `rate`, the music's clock zeroed, then the host's. */
function levelStart(p: Page, rate: number) {
  p.audio.music.restart();
  p.audio.music.cue('farm', rate, ZERO);
  p.audio.music.begin();
  p.host.rebase(0);
}

/** FuryScene follows host time on every display callback, including deferred draws. */
function playFor(p: Page, seconds: number, hz = 60) {
  for (let k = 0; k < Math.round(seconds * hz); k += 1) {
    p.frames.frame(p.frames.ms + 1000 / hz);
    p.audio.music.follow(p.host.now());
  }
}

/** The newest music voice the context started. */
function track(p: Page) {
  const source = p.context.started.at(-1);
  if (source === undefined || source.startAt === null)
    throw new Error('no track started');
  return { startAt: source.startAt, offset: source.offset, source };
}

/**
 * The host sim time the newest track plays its first beat at, as the
 * host's clock maps context time: where buffer position lead (beat 1)
 * leaves the mixer, less the context time of sim zero.
 */
function beatOne(p: Page, rate: number, decodedS: number) {
  const { startAt, offset } = track(p);
  const lead = musicLead(FARM, decodedS);
  return startAt + (lead - offset) / rate - p.host.device(0);
}

for (const [decode, decodedS] of Object.entries(DECODED))
  for (const rate of [1, 1.25])
    void test(`FuryMusic starts farm ${decode} at rate ${rate} so its first beat is heard within 1 ms of the sim time the level cued it for, on the host's clock zeroed in the same task, and 2 s of frames start nothing again`, async () => {
      const p = await page(decodedS);
      levelStart(p, rate);
      assert.equal(Math.abs(beatOne(p, rate, decodedS) - ZERO) < 0.001, true);
      playFor(p, 2);
      assert.equal(p.context.started.length, 1);
      assert.equal(Math.abs(p.audio.music.drift ?? 1) < 0.001, true);
    });

void test('a pause freezes the run and the track together: neither the host clock nor the context moves while the device is suspended, and after the resume beat 1 still falls on sim 0.3 with no restart', async () => {
  const p = await page(DECODED.gapless);
  levelStart(p, 1);
  playFor(p, 1);
  const before = [p.host.now(), p.context.currentTime];
  await p.engine.device.suspend();
  await p.context.settle();
  for (let k = 0; k < 120; k += 1) p.frames.frame();
  assert.deepEqual([p.host.now(), p.context.currentTime], before);
  void p.engine.device.resume();
  await p.context.settle();
  playFor(p, 1);
  assert.equal(Math.abs(p.host.now() - (before[0] ?? 0) - 1) < 0.02, true);
  assert.equal(p.context.started.length, 1);
  assert.equal(Math.abs(beatOne(p, 1, DECODED.gapless) - ZERO) < 0.001, true);
});

void test('a track whose decode lands 5 s into the level joins late on its beat: it starts now, as far into the loop as the level has got by the time the start is heard', async () => {
  const p = await page(null);
  levelStart(p, 1);
  playFor(p, 5);
  assert.equal(p.context.started.length, 0);
  assert.equal(p.audio.music.drift, null);
  await p.decode(DECODED.gapless);
  playFor(p, 1 / 60);
  const { startAt, offset } = track(p);
  assert.equal(Math.abs(startAt - p.context.currentTime) < 0.001, true);
  const heardS = p.host.now() + p.host.latencyS;
  assert.equal(Math.abs(offset - (heardS - ZERO)) < 0.002, true);
  assert.equal(Math.abs(beatOne(p, 1, DECODED.gapless) - ZERO) < 0.001, true);
});

void test("a hitch the host skips (its clock rebased half a second back) puts the track half a second ahead; the next frame reports that drift, rebases Fury's clock and reseeks the track onto the beat", async () => {
  const p = await page(DECODED.gapless);
  levelStart(p, 1);
  playFor(p, 1);
  const simS = p.host.now();
  p.frames.frame(p.frames.ms + 500);
  p.host.rebase(simS + 1 / 60);
  p.audio.music.follow(p.host.now());
  assert.equal(Math.abs((p.audio.music.drift ?? 0) - 0.4833) < 0.002, true);
  assert.equal(p.context.started.length, 2);
  assert.equal(Math.abs(beatOne(p, 1, DECODED.gapless) - ZERO) < 0.001, true);
  playFor(p, 1);
  assert.equal(p.context.started.length, 2);
});

void test('a level started again (Again) stops waiting for the old track: the new tick 0 cues and zeroes anew, and the beat lands on the new sim 0.3', async () => {
  const p = await page(DECODED.blind);
  levelStart(p, 1);
  playFor(p, 3);
  p.engine.stop();
  levelStart(p, 1.25);
  assert.equal(p.context.started.length, 2);
  assert.equal(Math.abs(beatOne(p, 1.25, DECODED.blind) - ZERO) < 0.001, true);
});

void test('a 15 ms loading hold between songs leaves the next first beat on the host clock without a reseek', async () => {
  const p = await page(DECODED.gapless);
  levelStart(p, 1);
  playFor(p, 1);
  p.audio.music.cue(null, 1, p.host.now());
  const held = p.host.now();
  p.frames.frame(p.frames.ms + 15);
  p.host.rebase(held);
  playFor(p, 1);
  const downbeat = p.host.now() + ZERO;
  p.audio.music.cue('farm', 1, downbeat);
  playFor(p, 1);
  assert.equal(p.context.started.length, 2);
  assert.ok(Math.abs(beatOne(p, 1, DECODED.gapless) - downbeat) < 0.001);
});

async function openingRun(
  recording: number | null,
  launch: 'live' | 'immediate',
) {
  const p = await page(recording);
  const { audio, host, frames } = p;
  const { music } = audio;
  const events: FuryEvent[] = [];
  const s = furySim.create({ seed: 11 }, events);
  const runner = new Runner(furySim, s, { clock: host, stall: 'play-on' });
  audio.setMix({ music: true, effects: false });
  music.restart();
  for (const ev of events)
    if (ev.type === 'music') music.cue(ev.track, ev.rate, ev.zero);
  music.begin(launch);
  host.rebase(0);
  const frame = (ms: number, beforeMarkMs = 0) => {
    frames.frame(frames.ms + ms);
    const { ctx, stall } = runner.frame((_tick, _events, _state, inFrame) => {
      if (inFrame !== 0) return;
      if (beforeMarkMs) frames.frame(frames.ms + beforeMarkMs);
      music.mark();
    });
    music.follow(Math.max(ctx.renderTime, ctx.tick / ctx.hz), s.phase);
    return stall;
  };
  return { p, s, frame };
}

for (const gap of [51, 64, 200])
  void test(`a ${gap} ms delay inside one running frame keeps one uninterrupted recording on the host beat`, async () => {
    const { p, s, frame } = await openingRun(DECODED.gapless, 'immediate');
    for (let i = 0; i < 180; i++) frame(1000 / 60);
    assert.equal(s.phase, 'wave');
    const first = track(p).source;
    assert.equal(frame(1000 / 60, gap), 'none');
    assert.ok(Math.abs((p.audio.music.drift ?? 0) - gap / 1000) < 0.001);
    assert.equal(frame(1000 / 60), 'none');
    assert.equal(p.context.started.length, 1);
    assert.equal(first.stopAt, null);
    assert.ok(Math.abs(beatOne(p, 1, DECODED.gapless) - s.grid.zero) < 0.001);
    p.host.dispose();
    await p.engine.dispose();
  });

const REFRESH = [60, 90, 120, 144];
for (const hz of REFRESH)
  void test(`a genuine skip at ${hz} Hz in the wave corrects the recorded loop on the skipped frame only`, async () => {
    const { p, frame } = await openingRun(DECODED.gapless, 'immediate');
    for (let i = 0; i < 3 * hz; i++) frame(1000 / hz);
    assert.equal(frame(450), 'rebased');
    assert.equal(p.context.started.length, 2);
    assert.ok(Math.abs(beatOne(p, 1, DECODED.gapless) - ZERO) < 0.001);
    frame(1000 / hz);
    assert.equal(p.context.started.length, 2);
    p.host.dispose();
    await p.engine.dispose();
  });

async function lossReport(recording: number | null = DECODED.gapless) {
  const { p, s, frame } = await openingRun(recording, 'immediate');
  for (let i = 0; i < 600; i++) frame(1000 / 60);
  assert.equal(s.phase, 'dead');
  return { p, s, frame };
}

void test('music on the idle death report runs through three dropped display frames and two wraps without replaying any part of the song', async () => {
  const { p, s, frame } = await lossReport();
  const { context, host } = p;
  const frozen = s.step;
  const song = track(p).source;
  assert.equal(context.started.length, 1);
  for (const gap of [460, 700, 520]) {
    for (let i = 0; i < 600; i++) frame(1000 / 30);
    assert.equal(frame(gap), 'rebased');
  }
  assert.equal(s.step, frozen);
  assert.deepEqual(
    context.started.map((v) => [v.startAt, v.stopAt]),
    [[song.startAt, null]],
  );
  p.engine.stop();
  levelStart(p, 1);
  assert.equal(context.started.length, 2);
  assert.ok(Math.abs(beatOne(p, 1, DECODED.gapless) - ZERO) < 0.001);
  host.dispose();
  await p.engine.dispose();
});

void test('a missing output timestamp for one display frame leaves the idle report on the same recording', async () => {
  const { p, frame } = await lossReport();
  const { context, host } = p;
  context.baseLatency = 0.032;
  context.timestamps = 'zero';
  frame(1000 / 60);
  context.timestamps = 'live';
  frame(1000 / 60);
  assert.equal(context.started.length, 1);
  assert.equal(track(p).source.stopAt, null);
  host.dispose();
  await p.engine.dispose();
});

void test('a late decode after the pony dies still joins the song once, then plays on through a skipped frame', async () => {
  const { p, frame } = await lossReport(null);
  assert.equal(p.context.started.length, 0);
  assert.equal((await p.decode(DECODED.gapless)).ok, true);
  frame(1000 / 60);
  const join = track(p);
  const expected = p.host.now() + p.host.latencyS - ZERO;
  assert.ok(Math.abs(join.offset - expected) < 1 / furySim.hz);
  assert.equal(frame(540), 'rebased');
  assert.equal(p.context.started.length, 1);
  assert.equal(join.source.stopAt, null);
  p.host.dispose();
  await p.engine.dispose();
});

async function missingStamp(latency = 0.032) {
  const p = await page(DECODED.gapless);
  levelStart(p, 1);
  playFor(p, 1);
  p.context.baseLatency = latency;
  p.context.timestamps = 'zero';
  return p;
}

async function checkUnbroken(p: Page, hz = 60) {
  playFor(p, 0.5, hz);
  assert.equal(p.context.started.length, 1);
  assert.equal(track(p).source.stopAt, null);
  assert.ok(Math.abs(beatOne(p, 1, DECODED.gapless) - ZERO) < 0.001);
  p.host.dispose();
  await p.engine.dispose();
}

void test('one slow first tick in combat cannot replace its track twice while the host stays on time', async () => {
  const p = await page(DECODED.gapless);
  levelStart(p, 1);
  playFor(p, 1);
  p.frames.frame();
  const hostS = p.host.now();
  p.frames.frame(p.frames.ms + 32);
  p.audio.music.mark();
  p.audio.music.follow(hostS);
  assert.ok(Math.abs((p.audio.music.drift ?? 0) - 0.032) < 0.001);
  await checkUnbroken(p);
});

for (const hz of REFRESH) {
  // A timestamp outage lasting one 60 Hz frame can span several callbacks.
  const readings = Math.ceil(hz / 60);
  for (const latency of [0.032, 0.064, 0.18]) {
    void test(`at ${hz} Hz a live fight keeps one loop through two short timestamp outages with ${latency}s fallback error`, async () => {
      const p = await missingStamp(latency);
      for (let i = 0; i < 2; i++) {
        p.context.timestamps = 'zero';
        playFor(p, readings / hz, hz);
        assert.ok(Math.abs((p.audio.music.drift ?? 0) + latency) < 0.001);
        p.context.timestamps = 'live';
        playFor(p, 1 / hz, hz);
      }
      await checkUnbroken(p, hz);
    });

    void test(`at ${hz} Hz a persistent ${latency}s music offset corrects once on callback ${readings + 1} and stays on beat`, async () => {
      const p = await missingStamp(latency);
      playFor(p, readings / hz, hz);
      assert.equal(p.context.started.length, 1);
      playFor(p, 1 / hz, hz);
      assert.equal(p.context.started.length, 2);
      assert.ok(Math.abs(beatOne(p, 1, DECODED.gapless) - ZERO) < 0.001);
      playFor(p, 1, hz);
      assert.equal(p.context.started.length, 2);
      p.host.dispose();
      await p.engine.dispose();
    });
  }
}

for (const gap of [16, 260, 530])
  void test(`a live opening whose first draw takes ${gap} ms starts only one track on the host downbeat`, async () => {
    const { p, s, frame } = await openingRun(DECODED.gapless, 'live');
    const { context, host } = p;
    frame(12);
    assert.equal(s.step, 1);
    assert.equal(frame(gap), gap > 250 ? 'rebased' : 'none');
    assert.equal(context.started.length, 1);
    assert.ok(Math.abs(beatOne(p, 1, DECODED.gapless) - ZERO) < 0.001);
    assert.equal(track(p).source.stopAt, null);
    for (let i = 0; i < 35; i++) frame(1000 / 60);
    assert.equal(context.started.length, 1);
    host.dispose();
    await p.engine.dispose();
  });

void test('a zero-step refresh before the first rendered tick cannot start a throwaway downbeat', async () => {
  const { p, s, frame } = await openingRun(DECODED.blind, 'live');
  frame(4);
  assert.equal(s.step, 0);
  frame(8);
  assert.equal(s.step, 1);
  assert.equal(frame(300), 'rebased');
  assert.equal(p.context.started.length, 1);
  assert.ok(Math.abs(beatOne(p, 1, DECODED.blind) - ZERO) < 0.001);
  p.host.dispose();
  await p.engine.dispose();
});
