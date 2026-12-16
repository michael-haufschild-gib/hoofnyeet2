import assert from 'node:assert/strict';
import test from 'node:test';
import fc from 'fast-check';
import {
  CHECK_EVERY,
  eventHash,
  type InputLog,
  InputLogRecorder,
  replay,
  Runner,
  type SimDef,
  StateShapeError,
  stateHash,
} from '../src/index.ts';
import { ManualClock } from './support/testkit.ts';
import {
  freshTally,
  type TallyAction,
  type TallyEvent,
  type TallyOptions,
  type TallyState,
  tallySim,
} from './support/tally-sim.ts';

type TallyLog = InputLog<TallyAction, TallyOptions>;

/** Steps a recorder by hand through `ticks` ticks, applying `inputs` as the Runner would. */
function record(
  ticks: number,
  inputs: readonly (readonly [number, TallyAction])[],
  seed = 7,
): { log: TallyLog; state: TallyState } {
  const { state, created } = freshTally(seed);
  const recorder = new InputLogRecorder<TallyAction, TallyOptions>(
    tallySim,
    { seed },
    state,
    created,
    { node: 'test' },
  );
  for (let tick = 1; tick <= ticks; tick += 1) {
    const actions = inputs.filter(([at]) => at === tick).map(([, a]) => a);
    for (const action of actions) recorder.input(tick, action);
    const out: TallyEvent[] = [];
    tallySim.step(state, actions, out);
    recorder.stepped(tick, state, out);
  }
  return { log: recorder.log(), state };
}

const TAPS: [number, TallyAction][] = [
  [3, 'L'],
  [3, 'R'],
  [90, { pick: 2 }],
  [121, 'L'],
  [300, 'R'],
];

void test('a recorder writes the format 1 header and takes the tick 0 check over the created state and its events', () => {
  const { log } = record(0, []);
  const { state, created } = freshTally();
  assert.deepEqual(log.header, {
    format: 1,
    game: 'tally',
    rules: 1,
    hz: 120,
    options: { seed: 7 },
    engine: { node: 'test' },
  });
  assert.equal(CHECK_EVERY, 120);
  assert.deepEqual(log.checks, [
    [0, stateHash(state), eventHash([[0, created[0]]])],
  ]);
  assert.equal(log.end, 0);
  assert.deepEqual(log.inputs, []);
});

void test('checks come every 120 ticks after the step, each hashing the events of (previous check, tick] as [tick, event] pairs', () => {
  const { log } = record(250, TAPS);
  assert.deepEqual(
    log.checks.map(([tick]) => tick),
    [0, 120, 240],
  );
  const window: [number, TallyEvent][] = [
    [3, { type: 'applied', tick: 3 }],
    [3, { type: 'applied', tick: 3 }],
    [50, { type: 'beat', tick: 50 }],
    [90, { type: 'applied', tick: 90 }],
    [100, { type: 'beat', tick: 100 }],
  ];
  assert.equal(log.checks[1]?.[2], eventHash(window));
  assert.equal(log.end, 250);
  assert.deepEqual(log.inputs, TAPS.slice(0, 4));
});

void test('a log snapshot does not change when the recorder records more afterwards', () => {
  const { state, created } = freshTally();
  const recorder = new InputLogRecorder(tallySim, { seed: 7 }, state, created);
  const before = recorder.log();
  recorder.input(1, 'L');
  tallySim.step(state, ['L'], []);
  recorder.stepped(1, state, []);
  assert.deepEqual(before.inputs, []);
  assert.equal(before.end, 0);
  assert.deepEqual(recorder.log().inputs, [[1, 'L']]);
});

void test('replaying a recorded log reaches the same state, summary and checks, with no mismatch', () => {
  const { log, state } = record(400, TAPS);
  const result = replay(tallySim, log);
  assert.equal(result.mismatch, null);
  assert.equal(stateHash(result.state), stateHash(state));
  assert.deepEqual(result.checks, log.checks);
  assert.deepEqual(result.summary, {
    steps: 400,
    score: state.score,
    events: result.events.length,
    applied: [3, 3, 90, 121, 300],
  });
  assert.deepEqual(result.events[0], [0, { type: 'start', tick: 0 }]);
  assert.deepEqual(
    result.events.map(([tick, event]) => [tick, event.type]),
    [
      [0, 'start'],
      [3, 'applied'],
      [3, 'applied'],
      [50, 'beat'],
      [90, 'applied'],
      [100, 'beat'],
      [121, 'applied'],
      [150, 'beat'],
      [200, 'beat'],
      [250, 'beat'],
      [300, 'applied'],
      [300, 'beat'],
      [350, 'beat'],
      [400, 'beat'],
    ],
  );
});

void test('an edited input shows up as a state mismatch at the first check after it, and the replay still runs to the end', () => {
  const { log } = record(400, TAPS);
  const edited: TallyLog = {
    ...log,
    inputs: log.inputs.map(([tick, a]) =>
      tick === 121 ? [tick, 'R'] : [tick, a],
    ),
  };
  const result = replay(tallySim, edited);
  assert.deepEqual(result.mismatch, { tick: 240, kind: 'state' });
  assert.equal(result.state.steps, 400);
});

void test('an edited event hash is an events mismatch, and a missing or extra check is a checks mismatch at its tick', () => {
  const { log } = record(400, TAPS);
  const checks = [...log.checks];
  const second = checks[2];
  if (second === undefined) throw new Error('no check at 240');
  checks[2] = [second[0], second[1], '0000000000000000'];
  assert.deepEqual(replay(tallySim, { ...log, checks }).mismatch, {
    tick: 240,
    kind: 'events',
  });
  assert.deepEqual(
    replay(tallySim, { ...log, checks: log.checks.slice(0, 2) }).mismatch,
    { tick: 240, kind: 'checks' },
  );
  assert.deepEqual(
    replay(tallySim, { ...log, checks: [...log.checks, [480, 'a', 'b']] })
      .mismatch,
    { tick: 480, kind: 'checks' },
  );
  checks[2] = [300, second[1], second[2]];
  assert.deepEqual(replay(tallySim, { ...log, checks }).mismatch, {
    tick: 240,
    kind: 'checks',
  });
});

void test('replay refuses a log of another game, rate or format, and one whose inputs are out of order or out of range', () => {
  const { log } = record(130, TAPS);
  const header = log.header;
  const cases: [string, TallyLog][] = [
    ['game', { ...log, header: { ...header, game: 'fury' } }],
    ['rate', { ...log, header: { ...header, hz: 60 } }],
    ['end', { ...log, end: -1 }],
    [
      'order',
      {
        ...log,
        inputs: [
          [5, 'L'],
          [4, 'R'],
        ],
      },
    ],
    ['tick 0', { ...log, inputs: [[0, 'L']] }],
    ['past end', { ...log, inputs: [[131, 'L']] }],
  ];
  for (const [what, bad] of cases)
    assert.throws(
      () => replay(tallySim, bad),
      /\[AGENT FIX\]: this InputLog cannot be replayed/,
      what,
    );
});

void test('a rules value that differs from the sim is replayed and left for the caller to judge', () => {
  const { log } = record(130, TAPS);
  const result = replay(tallySim, {
    ...log,
    header: { ...log.header, rules: 9 },
  });
  assert.equal(result.mismatch, null);
});

void test('the recorder refuses options that are not JSON data, naming the path', () => {
  const { state, created } = freshTally();
  assert.throws(
    () =>
      new InputLogRecorder(
        tallySim,
        { seed: 7, when: new Map() },
        state,
        created,
      ),
    (error: unknown) =>
      error instanceof StateShapeError && error.path === '$.when',
  );
});

void test('checks hash in the mode the sim names: legacy writes Infinity as a string, the default refuses it', () => {
  const infinite: SimDef<{ mend: number }, never, { type: 'x' }, null> = {
    id: 'infinite',
    rules: 1,
    hz: 60,
    hash: { nonFinite: 'legacy' },
    create: () => ({ mend: Number.POSITIVE_INFINITY }),
    step: () => {},
    time: () => 0,
    summary: () => ({}),
  };
  const s = infinite.create(null, []);
  const legacy = new InputLogRecorder(infinite, null, s, []);
  for (let tick = 1; tick <= 120; tick += 1) legacy.stepped(tick, s, []);
  assert.equal(legacy.log().checks[0]?.[1], stateHash({ mend: '∞' }));
  assert.equal(replay(infinite, legacy.log()).mismatch, null);
  const { hash: _legacy, ...strict } = infinite;
  assert.throws(
    () => new InputLogRecorder(strict, null, s, []),
    StateShapeError,
  );
});

/**
 * The tick a tap given before a frame lands at (design §3.1 rule 3), with the
 * clock as that frame reads it and `tick` the last tick stepped, or null for a
 * tap stamped at or before 0, the start of a run that never skips.
 */
function landing(
  clock: ManualClock,
  tick: number,
  stamp: number | null,
): number | null {
  const t = stamp === null ? clock.now() : clock.at(stamp);
  if (stamp !== null && t <= 0) return null;
  return Math.max(tick + 1, Math.ceil(t * tallySim.hz));
}

void test('any schedule of frames and stamped taps lands each tap at max(tick + 1, ceil(t * hz)) and replays to the same state and checks (fast-check)', () => {
  const tap = fc.record({
    frame: fc.nat(299),
    offsetMs: fc.integer({ min: -30, max: 120 }),
    action: fc.constantFrom<TallyAction>('L', 'R', { pick: 1 }),
    untimed: fc.boolean(),
  });
  fc.assert(
    fc.property(
      fc.array(fc.integer({ min: 4, max: 40 }), {
        minLength: 300,
        maxLength: 300,
      }),
      fc.array(tap, { maxLength: 40 }),
      fc.nat(1000),
      (frames, taps, seed) => {
        const clock = new ManualClock(1000);
        const { state, created } = freshTally(seed);
        const recorder = new InputLogRecorder<TallyAction, TallyOptions>(
          tallySim,
          { seed },
          state,
          created,
        );
        const runner = new Runner(tallySim, state, { clock, log: recorder });
        const lands: [tick: number, action: TallyAction][] = [];
        let drops = 0;
        frames.forEach((ms, frame) => {
          const given = taps
            .filter((t) => t.frame === frame)
            .map((t) => ({
              action: t.action,
              stamp: t.untimed ? null : clock.ms + t.offsetMs,
            }));
          for (const { action, stamp } of given) runner.input(action, stamp);
          clock.advance(ms / 1000);
          for (const { action, stamp } of given) {
            const tick = landing(clock, runner.tick, stamp);
            if (tick === null) drops += 1;
            else lands.push([tick, action]);
          }
          assert.equal(runner.frame(() => {}).stall, 'none');
          assert.equal(runner.tick, Math.floor(clock.now() * tallySim.hz));
        });
        const applied = lands
          .filter(([tick]) => tick <= runner.tick)
          .sort(([a], [b]) => a - b);
        assert.deepEqual(state.applied, applied);
        assert.equal(runner.dropped, drops);
        assert.equal(runner.pending, lands.length - applied.length);
        const log = recorder.log();
        const again = replay(tallySim, log);
        assert.equal(again.mismatch, null);
        assert.equal(stateHash(again.state), stateHash(state));
        assert.equal(
          log.inputs.length + runner.dropped + runner.pending,
          taps.length,
        );
      },
    ),
    { seed: 20261216, numRuns: 150 },
  );
});
