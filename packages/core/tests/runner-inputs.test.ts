import assert from 'node:assert/strict';
import test from 'node:test';
import { type ClockPort, replay, Runner, stateHash } from '../src/index.ts';
import { FRAME, msAt, play, setup } from './support/runner-harness.ts';
import { freshTally, type TallyAction, tallySim } from './support/tally-sim.ts';
import { ManualClock } from './support/testkit.ts';

void test('the runner rebases the clock to 0 when it starts and satisfies ClockPort with the testkit ManualClock', () => {
  const clock = new ManualClock(5000);
  clock.advance(3);
  const port: ClockPort = clock;
  const runner = new Runner(tallySim, freshTally().state, { clock: port });
  assert.deepEqual(clock.rebases, [0]);
  assert.equal(clock.now(), 0);
  assert.equal(runner.tick, 0);
  assert.deepEqual(runner.reasons, []);
});

void test('a frame steps every tick up to floor(now * hz), never rounding up past half a tick, and calls onTick after each one with its index in the frame', () => {
  const { clock, runner, state } = setup();
  clock.advance(0.105);
  const first = play(runner);
  assert.equal(first.stepped, 12);
  assert.ok(Math.abs(first.ctx.alpha - 0.6) < 1e-9, String(first.ctx.alpha));
  assert.deepEqual(first.ticks, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  assert.deepEqual(first.inFrame, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  assert.equal(state.steps, 12);
  clock.advance(FRAME);
  assert.deepEqual(play(runner).ticks, [13, 14]);
  assert.equal(play(runner).stepped, 0);
  assert.equal(runner.tick, 14);
});

void test('onTick receives the events of the tick it follows in one list reused every tick, and frame() returns the same result object every frame', () => {
  const { clock, runner } = setup();
  runner.input('L', msAt(clock, 0.03));
  clock.advance(0.25);
  const seen: string[] = [];
  let list: readonly unknown[] | null = null;
  let same = true;
  const first = runner.frame((tick, events) => {
    if (list !== null && list !== events) same = false;
    list = events;
    for (const event of events) seen.push(`${tick}:${event.type}`);
  });
  assert.deepEqual(seen, ['4:applied']);
  assert.equal(same, true);
  const firstStepped = first.stepped;
  clock.advance(FRAME);
  const second = runner.frame(() => {});
  assert.equal(second, first);
  assert.deepEqual([firstStepped, first.stepped], [30, 2]);
});

void test('a tap stamped inside tick 19 lands in step 19 even though the frame that resolves it comes later', () => {
  const { clock, runner, state } = setup();
  clock.advance(0.1);
  play(runner);
  runner.input('L', msAt(clock, 0.1504));
  assert.equal(play(runner).stepped, 0);
  assert.equal(runner.pending, 1);
  clock.advance(0.1);
  play(runner);
  assert.deepEqual(state.applied, [[19, 'L']]);
  assert.equal(runner.pending, 0);
});

void test('a tap stamped before the last stepped tick lands in the next tick, never in the past', () => {
  const { clock, runner, state } = setup();
  clock.advance(0.1);
  play(runner);
  runner.input('R', msAt(clock, 0.05));
  clock.advance(FRAME);
  play(runner);
  assert.deepEqual(state.applied, [[13, 'R']]);
});

void test('between ticks the runner previews arrived presses in order and logs each only on its due tick', () => {
  const { clock, runner, state, log } = setup();
  runner.input('L', clock.ms);
  runner.input('R', msAt(clock, 0.101));
  runner.input('L', msAt(clock, 0.102));
  runner.input('R', msAt(clock, 0.107));
  runner.input({ pick: 2 }, null);
  clock.advance(0.104);
  play(runner);
  const presses = runner.preview;
  assert.deepEqual(presses, ['R', 'L']);
  assert.deepEqual(state.applied, []);
  assert.deepEqual(log.log().inputs, []);
  assert.equal(runner.dropped, 1);
  clock.advance(0.002);
  play(runner);
  assert.equal(runner.preview, presses);
  assert.deepEqual(presses, ['R', 'L']);
  clock.advance(0.004);
  play(runner);
  assert.deepEqual(presses, []);
  assert.deepEqual(log.log().inputs, [
    [13, 'R'],
    [13, 'L'],
    [13, 'R'],
    [13, { pick: 2 }],
  ]);
  assert.deepEqual(state.applied, log.log().inputs);
});

void test('a pause drops a previewed tap and the gesture that resumes it cannot preview', () => {
  const { clock, runner, state } = setup();
  runner.input('L', clock.ms + 1);
  clock.advance(0.004);
  play(runner);
  assert.deepEqual(runner.preview, ['L']);
  runner.pause('user');
  assert.deepEqual(runner.preview, []);
  clock.advance(0.3);
  runner.resume();
  runner.input('R', clock.ms);
  clock.advance(0.003);
  play(runner);
  assert.deepEqual(runner.preview, []);
  clock.advance(FRAME);
  play(runner);
  assert.deepEqual(state.applied, []);
  assert.equal(runner.dropped, 2);
});

void test('a tap due after the frame target waits in the queue and lands in a later frame at its own tick', () => {
  const { clock, runner, state } = setup();
  clock.advance(0.1);
  play(runner);
  runner.input('L', msAt(clock, 0.1 + 3 * FRAME + 0.002));
  clock.advance(FRAME);
  play(runner);
  assert.deepEqual(state.applied, []);
  assert.equal(runner.pending, 1);
  clock.advance(3 * FRAME);
  play(runner);
  assert.deepEqual(state.applied, [[19, 'L']]);
});

void test('a tap waiting behind one applied before it keeps its own stamp when the queue closes the gap', () => {
  const { clock, runner, state } = setup();
  clock.advance(0.1);
  play(runner);
  runner.input('L', msAt(clock, 0.099));
  runner.input('R', msAt(clock, 0.1 + 3 * FRAME + 0.002));
  clock.advance(FRAME);
  play(runner);
  assert.deepEqual(state.applied, [[13, 'L']]);
  assert.equal(runner.pending, 1);
  for (let frame = 0; frame < 3; frame += 1) {
    clock.advance(FRAME);
    play(runner);
  }
  assert.deepEqual(state.applied, [
    [13, 'L'],
    [19, 'R'],
  ]);
  assert.equal(runner.pending, 0);
});

void test('a burst of 40 taps outgrows the queue storage twice, and the command already waiting and every tap still land at their own ticks', () => {
  const { clock, runner, state } = setup();
  clock.advance(0.1);
  play(runner);
  runner.input({ pick: 5 }, null);
  clock.advance(0.0004);
  assert.equal(play(runner).stepped, 0);
  const burst = Array.from({ length: 40 }, (_, i): [number, TallyAction] => [
    13 + i,
    i % 3 === 0 ? 'R' : 'L',
  ]);
  burst.forEach(([, action], i) => {
    runner.input(action, msAt(clock, 0.1001 + i / 120));
  });
  assert.equal(runner.pending, 41);
  while (runner.tick < 52) {
    clock.advance(FRAME);
    play(runner);
  }
  assert.deepEqual(state.applied, [[13, { pick: 5 }], ...burst]);
  assert.equal(runner.dropped, 0);
  assert.equal(runner.pending, 0);
});

void test('an untimed command lands at the first tick at or after the clock time of the frame that resolves it', () => {
  const { clock, runner, state } = setup();
  clock.advance(0.1);
  play(runner);
  runner.input({ pick: 2 }, null);
  clock.advance(0.1);
  play(runner);
  assert.deepEqual(state.applied, [[24, { pick: 2 }]]);
  runner.input({ pick: 1 }, null);
  clock.advance(0.0004);
  assert.equal(play(runner).stepped, 0);
  assert.equal(state.applied.length, 1);
  assert.equal(runner.pending, 1);
  clock.advance(FRAME);
  play(runner);
  assert.deepEqual(state.applied, [
    [24, { pick: 2 }],
    [25, { pick: 1 }],
  ]);
});

void test('input given from onTick waits for the next frame to resolve it, then lands at the clock time of that frame', () => {
  const { clock, runner, state } = setup();
  clock.advance(0.1);
  runner.frame((tick) => {
    if (tick !== 3) return;
    runner.input({ pick: 1 }, null);
    runner.input('L', clock.ms);
  });
  assert.deepEqual(state.applied, []);
  assert.equal(runner.pending, 2);
  clock.advance(0.004);
  assert.equal(play(runner).stepped, 0);
  assert.equal(runner.pending, 2);
  clock.advance(FRAME);
  assert.deepEqual(play(runner).ticks, [13, 14]);
  assert.deepEqual(state.applied, [
    [13, { pick: 1 }],
    [13, 'L'],
  ]);
  assert.equal(runner.pending, 0);
});

void test('inputs apply in (tick, arrival) order: an earlier stamp delivered later still lands first, ties keep arrival order', () => {
  const { clock, runner, state } = setup();
  clock.advance(0.1);
  play(runner);
  runner.input('L', msAt(clock, 0.1505));
  runner.input('R', msAt(clock, 0.142));
  runner.input({ pick: 3 }, msAt(clock, 0.1501));
  clock.advance(0.1);
  play(runner);
  assert.deepEqual(state.applied, [
    [18, 'R'],
    [19, 'L'],
    [19, { pick: 3 }],
  ]);
});

void test('a tap stamped at or before the instant the run started is dropped, as the gesture that started it', () => {
  const { clock, runner, state } = setup();
  runner.input('L', clock.ms);
  runner.input('R', clock.ms - 40);
  runner.input('L', clock.ms + 3);
  clock.advance(FRAME);
  play(runner);
  assert.equal(runner.dropped, 2);
  assert.deepEqual(state.applied, [[1, 'L']]);
});

void test('an input with a timestamp that is not a finite number is refused before it can stall the queue', () => {
  const { runner } = setup();
  assert.throws(() => runner.input('L', Number.NaN), /\[AGENT FIX\].*eventMs/);
  assert.equal(runner.pending, 0);
});

void test('the log holds every applied action at the tick that applied it and none of the dropped ones; replay matches live', () => {
  const { clock, runner, state, log } = setup();
  const taps: [number, TallyAction][] = [
    [0.03, 'L'],
    [0.41, 'R'],
    [1.2, { pick: 4 }],
    [2.05, 'L'],
  ];
  let next = 0;
  for (let frame = 0; frame < 3 * 60; frame += 1) {
    for (
      let tap = taps[next];
      tap !== undefined && tap[0] <= clock.now() + FRAME;
      tap = taps[next]
    ) {
      runner.input(tap[1], msAt(clock, tap[0]));
      next += 1;
    }
    if (frame === 100) {
      runner.input('R', clock.ms);
      runner.pause('blur');
      runner.resume();
    }
    clock.advance(FRAME);
    play(runner);
  }
  const recorded = log.log();
  assert.deepEqual(
    recorded.inputs.map(([tick]) => tick),
    state.applied.map(([tick]) => tick),
  );
  assert.equal(runner.dropped, 1);
  assert.equal(recorded.end, 360);
  assert.deepEqual(
    recorded.checks.map(([tick]) => tick),
    [0, 120, 240, 360],
  );
  const again = replay(tallySim, recorded);
  assert.equal(again.mismatch, null);
  assert.equal(stateHash(again.state), stateHash(state));
});

void test('a resume action cancels held input on the first tick after a long pause, even in a frame that steps twelve ticks', () => {
  const { runner, clock, state, log } = setup();
  clock.advance(0.1);
  play(runner);
  runner.pause('user');
  clock.advance(8);
  runner.resume('L');
  runner.resume('R');
  runner.input('R', clock.ms);
  clock.advance(0.1);
  play(runner);
  assert.deepEqual(state.applied, [[13, 'L']]);
  assert.deepEqual(log.log().inputs, [[13, 'L']]);
  assert.equal(runner.dropped, 1);
});

void test('the runner keeps tied inputs on the eighth tick in order and a later stamp on the ninth from 5 to 120 Hz', () => {
  for (const start of [1000, 5000, 50_000_000]) {
    for (const hz of [5, 30, 60, 120]) {
      const clock = new ManualClock(start);
      const state = freshTally().state;
      const runner = new Runner(tallySim, state, { clock });
      const first = start + 100;
      const edge = first + 8000 / tallySim.hz;
      runner.input('L', first);
      runner.input('R', edge);
      runner.input({ pick: 1 }, edge);
      runner.input({ pick: 2 }, first + 66.671);
      for (let i = 1; i <= hz / 5; i++) {
        clock.ms = start + (1000 * i) / hz;
        play(runner);
      }
      assert.deepEqual(state.applied, [
        [12, 'L'],
        [20, 'R'],
        [20, { pick: 1 }],
        [21, { pick: 2 }],
      ]);
    }
  }
});
