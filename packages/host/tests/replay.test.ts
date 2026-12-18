import assert from 'node:assert/strict';
import test from 'node:test';
import type { InputLog } from '@kiln/core';
import {
  type MetronomeLane,
  type MetronomeOptions,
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
