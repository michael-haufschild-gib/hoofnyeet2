import assert from 'node:assert/strict';
import test from 'node:test';
import { metronomeTaps } from '../../testkit/src/index.ts';
import type { Presenter } from '../src/index.ts';
import {
  bootRecord,
  game,
  levelRecord,
  MetronomeProbe,
  type MetronomeTypes,
  play,
  type ProbeCall,
  rig,
  settled,
  type Tap,
} from './support/rig.ts';

void test('a presenter that throws on its 31st frame, just after the first beat was hit, fails the run with status failed (frame, retry), leaves the save banked as quit and stored, and a pagehide after it marks the exit clean', async () => {
  const r = rig();
  const journal: ProbeCall[] = [];
  const first = new MetronomeProbe('first', journal);
  const boom = new MetronomeProbe('boom', journal, 31);
  const run = r.host.start(game([first, boom]), { seed: 7, level: 1 });
  await settled(run);
  const zero = r.platform.frames.ms;
  const [beat] = metronomeTaps({ seed: 7, level: 1 });
  const taps: Tap[] =
    beat === undefined ? [] : [[zero + beat[0] * 1000, beat[1]]];
  play(r.platform, 60, zero + 600, taps);
  assert.deepEqual(run.status.get(), {
    kind: 'failed',
    error: 'frame',
    retry: true,
    detail: 'Error: boom failed on frame 31',
  });
  assert.deepEqual(run.save.get(), { best: 1, plays: 0 });
  assert.equal(
    r.platform.kv.stored.get('kiln:metronome:save'),
    '{"version":2,"data":{"best":1,"plays":0}}',
  );
  assert.deepEqual(
    [r.platform.frames.listening, boom.frames, first.frames],
    [0, 31, 31],
  );
  r.platform.emit('hidden');
  r.platform.emit('pagehide');
  assert.deepEqual(bootRecord(r), levelRecord(r, true));
});

void test('a failed run restarts on Retry: the level loads again, the presenters reset and frames come back', async () => {
  const r = rig();
  const journal: ProbeCall[] = [];
  const boom = new MetronomeProbe('boom', journal, 1);
  const run = r.host.start(game([boom]), { seed: 7, level: 1 });
  await settled(run);
  r.platform.frame();
  assert.equal(run.status.get().kind, 'failed');
  run.restart({ seed: 7, level: 1 });
  assert.deepEqual(await settled(run), { kind: 'running' });
  r.platform.frame();
  assert.deepEqual(
    journal
      .filter((call) => call.hook === 'reset' || call.hook === 'frame')
      .map((call) => call.hook),
    ['reset', 'frame'],
  );
});

void test('in debug the host fails the run on its 30th frame, tick 60, when a presenter frame writes the sim state, and never checks without debug', async () => {
  const meddler: Presenter<MetronomeTypes> = {
    name: 'meddler',
    frame: (s) => {
      Reflect.set(s, 'strays', s.strays + 1);
    },
    dispose: () => undefined,
  };
  const statusAfter = async (debug: boolean) => {
    const r = rig({ debug });
    const run = r.host.start(game([], { scene: () => [meddler] }), {
      seed: 7,
      level: 1,
    });
    await settled(run);
    play(r.platform, 60, r.platform.frames.ms + 500);
    return run.status.get();
  };
  assert.deepEqual(await statusAfter(true), {
    kind: 'failed',
    error: 'frame',
    retry: true,
    detail:
      "Error: [AGENT FIX]: a presenter's frame or GameDef.ui changed the sim state at tick 60; they read the state the host hands them, never write it.",
  });
  assert.deepEqual(await statusAfter(false), { kind: 'running' });
});
