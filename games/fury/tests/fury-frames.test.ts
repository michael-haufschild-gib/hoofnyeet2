import assert from 'node:assert/strict';
import test from 'node:test';
import {
  InputLogRecorder,
  random,
  replay,
  Runner,
} from '../../../packages/core/src/index';
import { ManualClock } from '../../../packages/testkit/src/index';
import { type EnemyPlacement, sampleEnemy } from '../src/sim/combat/paths';
import { type FuryAction, furySim } from '../src/sim/def';
import type { Enemy, FuryEvent, FuryState } from '../src/sim/types/types';

/** Fury's sim steps per second. */
const HZ = furySim.hz;

const IGNORE_TICKS = () => {};

/**
 * Fury's seed 11 on a Runner over a ManualClock that plays on through
 * frame gaps, as Fury's GameDef has it (games/fury/src/game.ts#startFury),
 * recording its InputLog as the host's levels do.
 */
function furyRunner() {
  const clock = new ManualClock(1000);
  const options = { seed: 11 };
  const created: FuryEvent[] = [];
  const state = furySim.create(options, created);
  const recorder = new InputLogRecorder<FuryAction, typeof options>(
    furySim,
    options,
    state,
    created,
  );
  const runner = new Runner(furySim, state, {
    clock,
    stall: 'play-on',
    log: recorder,
  });
  return { clock, runner, state, log: () => recorder.log() };
}

type Played = ReturnType<typeof furyRunner>;

/** Plays `seconds` of display frames at `fps`. */
function playFor({ clock, runner }: Played, seconds: number, fps: number) {
  for (let frame = 0; frame < seconds * fps; frame += 1) {
    clock.advance(1 / fps);
    runner.frame(IGNORE_TICKS);
  }
}

/** A tap's stamp in clock seconds, the tick the Runner applied it at, and the tick W0's loop would have. */
interface Judged {
  readonly at: number;
  readonly tick: number;
  readonly w0: number;
}

/**
 * A tap between every two of 40 s of display frames at `fps`, each at a
 * seeded instant, judged by the Runner on its stamp. W0's loop (quarry
 * lib/fury/session.ts) put a tap in an inbox that the first step of the
 * next frame drained, so it judged it at the tick after the last frame's
 * time: frame `k` stands at tick k * 120 / fps.
 */
function judgedAt(fps: number) {
  const run = furyRunner();
  const { clock, runner } = run;
  const roll = random(fps);
  const taps: { at: number; w0: number }[] = [];
  for (let frame = 0; frame < 40 * fps; frame += 1) {
    const last = clock.ms;
    clock.advance(1 / fps);
    const stamp = last + roll() * (clock.ms - last);
    runner.input(frame % 2 === 0 ? 'L' : 'R', stamp);
    taps.push({ at: clock.at(stamp), w0: (frame * HZ) / fps + 1 });
    runner.frame(IGNORE_TICKS);
  }
  playFor(run, 0.1, fps);
  const log = run.log();
  const judged: Judged[] = taps.map((tap, i) => ({
    ...tap,
    tick: log.inputs[i]?.[0] ?? -1,
  }));
  return { judged, log, dropped: runner.dropped, state: run.state };
}

void test("Fury's taps stamped at seeded instants between 30, 60 and 120 fps display frames each land on the first tick at or after the stamp, none dropped, (120 / fps - 1) / 2 ticks later on average than W0's frame-quantised loop judged them, and the run replays from its tick log", () => {
  for (const fps of [30, 60, 120]) {
    const { judged, log, dropped, state } = judgedAt(fps);
    const late = judged.map(({ at, tick }) => tick - at * HZ);
    const shift =
      judged.reduce((sum, { tick, w0 }) => sum + tick - w0, 0) / judged.length;
    assert.deepEqual([log.inputs.length, dropped], [40 * fps, 0], fps + ' fps');
    const replayed = replay(furySim, log);
    assert.deepEqual(
      [replayed.mismatch, replayed.state.step],
      [null, state.step],
      fps + ' fps: the stamped run replays from its tick log',
    );
    assert.deepEqual(
      late.filter((ticks) => ticks < -1e-9 || ticks >= 1),
      [],
      fps + ' fps: a tap judged before its stamp or a tick after it',
    );
    const expected = (HZ / fps - 1) / 2;
    assert.ok(
      Math.abs(shift - expected) < 0.1,
      fps + ' fps: shifted ' + shift + ' ticks, not ' + expected,
    );
  }
});

void test("W0's frame-quantised loop at 30 fps judged some of Fury's taps more than two ticks before they were given, which stamping never does", () => {
  const { judged } = judgedAt(30);
  const early = Math.min(...judged.map(({ at, w0 }) => w0 - at * HZ));
  const stamped = Math.min(...judged.map(({ at, tick }) => tick - at * HZ));
  assert.ok(early < -2, 'W0 at most ' + early + ' ticks early');
  assert.ok(stamped > -1e-9, 'stamped ' + stamped + ' ticks early');
});

void test('a play-on Runner never catches Fury up more than 0.25 s in one frame: it steps through a 0.2 s hitch at once, skips 0.3 s and 5 s ones, which W0 caught up in up to 600 steps, and lands a tap given in a skipped one on the first tick after it', () => {
  const run = furyRunner();
  const { clock, runner } = run;
  playFor(run, 1, 60);
  const seen: [number, string, number, number][] = [];
  for (const gap of [0.2, 0.3, 5]) {
    const from = runner.tick;
    clock.advance(0.1043);
    runner.input('L', clock.ms);
    clock.advance(gap - 0.1043);
    const { stall, stepped } = runner.frame(IGNORE_TICKS);
    playFor(run, 1 / 60, 60);
    seen.push([
      gap,
      stall,
      stepped,
      (run.log().inputs.at(-1)?.[0] ?? 0) - from,
    ]);
    playFor(run, 1, 60);
  }
  assert.deepEqual(seen, [
    [0.2, 'none', 24, 13],
    [0.3, 'rebased', 0, 1],
    [5, 'rebased', 0, 1],
  ]);
  assert.deepEqual(
    [runner.dropped, runner.paused, run.log().inputs.length],
    [0, false, 3],
  );
});

/** Plays `fps` frames until seed 11 has an attacker marching in, more than `lead` s from its beat. */
function marcherAt(run: Played, fps: number, lead: number): Enemy {
  const { state } = run;
  const marching = (s: FuryState) =>
    s.enemies.find(
      (e) =>
        e.path.type === 'march' && !e.shove && !e.wait && e.at - s.time > lead,
    );
  for (let frame = 0; frame < 30 * fps; frame += 1) {
    const found = marching(state);
    if (found) return found;
    playFor(run, 1 / fps, fps);
  }
  throw new Error('seed 11 sent nobody marching in 30 s');
}

/** How far each of `xs` is from the one before, in multiples of `unit`. */
function strides(xs: readonly number[], unit: number) {
  return xs.slice(1).map((x, i) => Math.abs(x - (xs[i] ?? x)) / unit);
}

void test("a marching attacker of Fury's seed 11 drawn at the Runner's render time (sampleEnemy) moves the same distance every 90 and 144 Hz display frame, where drawn at its last tick it stands still or jumps two ticks on some frames", () => {
  const out: EnemyPlacement = { x: 0, y: 0, d: 0, side: 1 };
  for (const fps of [90, 144]) {
    const run = furyRunner();
    const e = marcherAt(run, fps, 0.8);
    const drawn: number[] = [];
    const ticked: number[] = [];
    for (let frame = 0; frame < fps / 2; frame += 1) {
      run.clock.advance(1 / fps);
      const { ctx } = run.runner.frame(IGNORE_TICKS);
      drawn.push(sampleEnemy(e, ctx.renderTime, out).x);
      ticked.push(e.x);
    }
    const uneven = strides(drawn, e.v / fps).filter(
      (frames) => Math.abs(frames - 1) > 1e-6,
    );
    const ticks = new Set(strides(ticked, e.v / HZ).map(Math.round));
    assert.deepEqual(uneven, [], fps + ' Hz');
    assert.deepEqual(
      [...ticks].sort((a, b) => a - b),
      fps === 144 ? [0, 1] : [1, 2],
    );
  }
});
