import assert from 'node:assert/strict';
import test from 'node:test';
import { replay, Runner, stateHash } from '../../core/src/index.ts';
import {
  ManualClock,
  METRONOME_WINDOW,
  metronomeBeatTick,
  metronomeBot,
  type MetronomeEvent,
  type MetronomeLane,
  metronomeLane,
  metronomeSim,
  type MetronomeState,
  metronomeTaps,
  playSim,
} from '../src/index.ts';

const RUN = { seed: 7, level: 1 };

/** Plays RUN with `taps` ([tick, lane]) and returns the state and every event by tick. */
function playTaps(taps: readonly (readonly [number, MetronomeLane])[]) {
  return playSim(metronomeSim, {
    options: RUN,
    bot: (_s, tick) =>
      taps.filter(([at]) => at === tick + 1).map(([, lane]) => lane),
    until: (s) => s.endedAt !== null,
    maxTicks: 1000,
  });
}

void test('the metronome draws the lanes LLLRLLRR for seed 7 level 1 and RRRLRRRR for level 2, beats every 60 ticks from tick 60', () => {
  const lanes = (level: number) =>
    Array.from({ length: 8 }, (_, beat) =>
      metronomeLane({ seed: 7, level }, beat),
    ).join('');
  assert.equal(lanes(1), 'LLLRLLRR');
  assert.equal(lanes(2), 'RRRLRRRR');
  assert.deepEqual(
    Array.from({ length: 8 }, (_, beat) => metronomeBeatTick(beat)),
    [60, 120, 180, 240, 300, 360, 420, 480],
  );
});

void test('metronomeBot hits all 8 beats of seed 7 level 1 on their ticks, ends the level at tick 480, and its log replays to the same state', () => {
  const played = playSim(metronomeSim, {
    options: RUN,
    bot: metronomeBot,
    until: (s) => s.endedAt !== null,
    maxTicks: 1000,
  });
  assert.deepEqual(played.log.inputs, [
    [60, 'L'],
    [120, 'L'],
    [180, 'L'],
    [240, 'R'],
    [300, 'L'],
    [360, 'L'],
    [420, 'R'],
    [480, 'R'],
  ]);
  assert.deepEqual(played.summary, {
    hits: 8,
    misses: 0,
    strays: 0,
    end: 480,
    beats: 8,
  });
  assert.deepEqual(played.events.slice(-3), [
    [480, { type: 'hit', beat: 7, lane: 'R' }],
    [480, { type: 'beat', beat: 7, lane: 'R' }],
    [480, { type: 'end', hits: 8, misses: 0 }],
  ]);
  const run = replay(metronomeSim, played.log);
  assert.equal(run.mismatch, null);
  assert.equal(stateHash(run.state), stateHash(played.state));
});

void test('with no taps every beat is missed late one tick after its window, the level ends at tick 493 and its time stays 493 / 120 s', () => {
  const played = playTaps([]);
  assert.equal(METRONOME_WINDOW, 12);
  assert.deepEqual(played.summary, {
    hits: 0,
    misses: 8,
    strays: 0,
    end: 493,
    beats: 8,
  });
  assert.deepEqual(played.events.slice(0, 3), [
    [0, { type: 'start', level: 1 }],
    [60, { type: 'beat', beat: 0, lane: 'L' }],
    [73, { type: 'miss', beat: 0, why: 'late' }],
  ]);
  const s = played.state;
  const out: MetronomeEvent[] = [];
  for (let n = 0; n < 50; n += 1) metronomeSim.step(s, ['L'], out);
  assert.equal(s.tick, 543);
  assert.equal(metronomeSim.time(s), 493 / 120);
  assert.deepEqual(out, []);
});

void test('a tap 12 ticks early hits, the wrong lane in the window misses the beat, and a tap 13 ticks out is a stray that leaves the beat open', () => {
  const played = playTaps([
    [48, 'L'],
    [107, 'L'],
    [125, 'R'],
    [180, 'L'],
  ]);
  const decided = played.events.filter(
    ([, ev]) => ev.type === 'hit' || ev.type === 'miss' || ev.type === 'stray',
  );
  assert.deepEqual(decided.slice(0, 4), [
    [48, { type: 'hit', beat: 0, lane: 'L' }],
    [107, { type: 'stray', lane: 'L' }],
    [125, { type: 'miss', beat: 1, why: 'wrong' }],
    [180, { type: 'hit', beat: 2, lane: 'L' }],
  ]);
  assert.deepEqual(
    [played.state.hits, played.state.misses, played.state.strays],
    [2, 6, 1],
  );
});

void test('metronome create refuses level 0 and seed 1.5 with an [AGENT FIX] RangeError', () => {
  assert.throws(
    () => metronomeSim.create({ seed: 7, level: 0 }, []),
    /\[AGENT FIX\]: the metronome's level is 0; give a whole number from 1\./,
  );
  assert.throws(
    () => metronomeSim.create({ seed: 1.5, level: 1 }, []),
    /\[AGENT FIX\]: the metronome's seed is 1\.5; give a whole number from 0\./,
  );
});

/** RUN on a Runner at `hz` display frames, each tap of metronomeTaps given once the wall clock has passed it, up to tick 600. */
function playAtCadence(hz: number): MetronomeState {
  const clock = new ManualClock();
  const runner = new Runner(metronomeSim, metronomeSim.create(RUN, []), {
    clock,
  });
  for (let frame = 1; runner.tick < 600; frame += 1) {
    const lastMs = clock.ms;
    clock.ms = (frame * 1000) / hz;
    for (const [atS, lane] of metronomeTaps(RUN))
      if (atS * 1000 > lastMs && atS * 1000 <= clock.ms)
        runner.input(lane, atS * 1000);
    runner.frame(() => {});
  }
  return runner.state;
}

void test('metronomeTaps pressed at their times reach the state metronomeBot reaches at tick 600, at 20, 60 and 144 Hz display frames alike', () => {
  const bot = playSim(metronomeSim, {
    options: RUN,
    bot: metronomeBot,
    maxTicks: 600,
  });
  assert.deepEqual(metronomeTaps(RUN), [
    [0.5, 'L'],
    [1, 'L'],
    [1.5, 'L'],
    [2, 'R'],
    [2.5, 'L'],
    [3, 'L'],
    [3.5, 'R'],
    [4, 'R'],
  ]);
  for (const hz of [20, 60, 144]) {
    const state = playAtCadence(hz);
    assert.equal(state.tick, 600);
    assert.equal(stateHash(state), stateHash(bot.state), `at ${hz} Hz`);
  }
});
