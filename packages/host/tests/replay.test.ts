import assert from 'node:assert/strict';
import test from 'node:test';
import type { InputLog } from '@kiln/core';
import {
  type MetronomeLane,
  type MetronomeOptions,
  metronome,
  metronomeBot,
  metronomeSim,
  playSim,
} from '../../testkit/src/index.ts';
import { bootRecord, game, play, rig, settled } from './support/rig.ts';

const O = { seed: 7, level: 1 } as const;
const SAVE = 'kiln:metronome:save';

/** The bot's perfect run of `O`, as an InputLog. */
function botLog(): InputLog<MetronomeLane, MetronomeOptions> {
  return playSim(metronomeSim, {
    options: O,
    bot: metronomeBot,
    until: (s) => s.endedAt !== null,
    maxTicks: 1000,
  }).log;
}

void test('a replay keeps checking the recorded ticks after a presenter offers to retire', async (t) => {
  const { host, platform } = rig();
  t.after(() => host.dispose());
  const previous = host.start(game(), O);
  await settled(previous);
  play(platform, 60, platform.frames.ms + 6500);
  const tape = previous.log();
  previous.dispose();
  const run = host.start(
    game([], {
      scene: () => [
        {
          name: 'film',
          frame: (s) => (s.endedAt === null ? undefined : 'retired'),
          dispose() {},
        },
      ],
    }),
    O,
    tape,
  );
  await settled(run);
  play(platform, 60, platform.frames.ms + 6500);
  assert.equal(run.log().end, 780);
  assert.deepEqual(run.log(), tape);
});

void test('a replay of the bot log banks its run into Run.save only: the stored save stays absent and the boot record clean through its end and its dispose', async () => {
  const r = rig();
  const run = r.host.start(game(), O, botLog());
  await settled(run);
  play(r.platform, 60, r.platform.frames.ms + 4000);
  const after = () => [
    run.status.get().kind,
    run.save.get(),
    r.platform.kv.stored.get(SAVE),
    bootRecord(r),
  ];
  const record = { token: null, clean: true, crashes: 0 };
  assert.deepEqual(after(), [
    'ended',
    { best: 8, plays: 1 },
    undefined,
    record,
  ]);
  run.restart(O);
  await settled(run);
  play(r.platform, 60, r.platform.frames.ms + 1000);
  r.platform.emit('hidden');
  run.dispose();
  assert.deepEqual(after(), [
    'disposed',
    { best: 8, plays: 1 },
    undefined,
    record,
  ]);
});

void test('start refuses a replay at options other than its log header, or of other rules, with an [AGENT FIX] error, and leaves the run before it playing', async () => {
  const r = rig();
  const live = r.host.start(game(), O);
  await settled(live);
  const log = botLog();
  const tried = (o: MetronomeOptions, replay: typeof log) => {
    try {
      r.host.start(game(), o, replay);
      return 'started';
    } catch (error) {
      return error instanceof Error ? error.message : String(error);
    }
  };
  assert.deepEqual(
    [
      tried({ seed: 8, level: 1 }, log),
      tried(O, { ...log, header: { ...log.header, rules: 99 } }),
      live.status.get(),
    ],
    [
      '[AGENT FIX]: this replay was started at options other than its log header holds; start it at replay.header.options.',
      '[AGENT FIX]: this replay is a log of metronome rules 99 at 120 Hz (format 1), and the game is metronome rules 1 at 120 Hz; replay a log this game recorded under its current rules.',
      { kind: 'running' },
    ],
  );
});

void test('a replay whose log was tampered at its tick 120 check fails the run at tick 120, without retry, naming the check', async () => {
  const r = rig();
  const log = botLog();
  const checks = log.checks.map((check) =>
    check[0] === 120 ? ([120, 'tampered', check[2]] as const) : check,
  );
  const run = r.host.start(game(), O, { ...log, checks });
  await settled(run);
  play(r.platform, 60, r.platform.frames.ms + 3000);
  assert.deepEqual(
    [run.status.get(), run.log().end],
    [
      {
        kind: 'failed',
        error: 'frame',
        retry: false,
        detail:
          'Error: [AGENT FIX]: the replay parted from its log at the tick 120 check (state); the sim no longer plays this log as it was recorded. Bump its rules if the change was meant, else bisect to the first bad tick.',
      },
      120,
    ],
  );
});

void test('a compound control records both actions on the same tick without repeating them on subsequent frames', async () => {
  const r = rig();
  const demo = game([], {
    autoplay: () => (state, batch) => {
      if (state.tick === 0) batch.push('R', 'L');
    },
  });
  const run = r.host.start(demo, O);
  await settled(run);
  play(r.platform, 30, r.platform.frames.ms + 320);
  assert.deepEqual(run.log().inputs, [
    [1, 'R'],
    [1, 'L'],
  ]);
  run.dispose();
});

void test('an automatic player makes the same recorded decisions at 30 Hz and 144 Hz, through a hold and extra live presses', async () => {
  const r = rig();
  const expected = botLog();
  let starts = 0;
  const demo = game([], {
    cues: { ...metronome.cues, on: { hit: { sound: 'coin', hapticMs: 8 } } },
    autoplay() {
      starts += 1;
      return (state, batch) => {
        for (const input of metronomeBot(state, state.tick)) batch.push(input);
      };
    },
  });
  const run = r.host.start(demo, O);
  await settled(run);
  for (const hz of [30, 144]) {
    if (hz === 144) {
      run.restart(O);
      await settled(run);
    }
    const before = r.platform.frames.ms;
    run.command({ type: 'tap', lane: 'R' });
    play(r.platform, hz, before + 750, [[before + 25, 'L']]);
    run.pause('loading');
    const held = run.log().end;
    play(r.platform, hz, r.platform.frames.ms + 500);
    assert.equal(run.log().end, held);
    run.resume('loading');
    play(r.platform, hz, r.platform.frames.ms + 4000);
    assert.equal(run.status.get().kind, 'ended');
    assert.deepEqual(run.log().inputs, expected.inputs);
    assert.deepEqual(run.log().checks, expected.checks);
    assert.equal(run.save.get().best, 8);
    assert.equal(r.platform.kv.stored.get(SAVE), undefined);
  }
  run.dispose();
  const replay = r.host.start(demo, O, expected);
  await settled(replay);
  play(r.platform, 60, r.platform.frames.ms + 4000);
  assert.equal(starts, 2);
  assert.equal(replay.status.get().kind, 'ended');
  assert.deepEqual(replay.log().inputs, expected.inputs);
  assert.deepEqual(r.platform.haptics.pulses, []);
  replay.dispose();
  assert.deepEqual(bootRecord(r), { token: null, clean: true, crashes: 0 });
});
