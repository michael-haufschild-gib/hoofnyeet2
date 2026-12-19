import assert from 'node:assert/strict';
import test from 'node:test';
import { hashSeed, nextRandom, stateHash, stream } from '@kiln/core';
import {
  FakeKv,
  metronomeBot,
  metronomeSim,
  metronomeTaps,
  playSim,
} from '../../testkit/src/index.ts';
import { openBoot, type Presenter, type Run } from '../src/index.ts';
import {
  bootRecord,
  game,
  levelRecord,
  MetronomeProbe,
  type MetronomeTypes,
  play,
  type ProbeCall,
  rig,
  type Rig,
  settled,
  type Tap,
} from './support/rig.ts';

const O = { seed: 7, level: 1 } as const;
const SAVE = 'kiln:metronome:save';

/** The metronome's perfect taps for `O`, from page time `zero`. */
function taps(zero: number): Tap[] {
  return metronomeTaps(O).map(([atS, lane]) => [zero + atS * 1000, lane]);
}

/** Resumes `run` inside a gesture; the status and the audio device's state once the context answered. */
async function resumeInGesture(r: Rig, run: Run<MetronomeTypes>) {
  r.context.gesture(() => run.resume());
  await r.context.settle();
  return [run.status.get(), r.host.audio.device.state];
}

/** A rig with a run of `O` loaded and its audio unlocked by a bare gesture. */
async function started(definition = game()) {
  const r = rig();
  const run = r.host.start(definition, O);
  await settled(run);
  r.context.gesture(() => r.platform.input.gesture('pointerdown'));
  await r.context.settle();
  return { r, run, zero: r.platform.frames.ms };
}

void test('a hidden page pauses the run, suspends audio, banks the hits so far as hidden, stores the save and writes an unclean resume token; visible keeps it paused until resume', async () => {
  const { r, run, zero } = await started();
  play(r.platform, 60, zero + 600, taps(zero));
  r.platform.emit('hidden');
  await r.context.settle();
  assert.deepEqual(
    [
      run.status.get(),
      r.host.audio.device.state,
      r.platform.kv.stored.get(SAVE),
    ],
    [
      { kind: 'paused', reasons: ['hidden'] },
      'suspended',
      '{"version":2,"data":{"best":1,"plays":0}}',
    ],
  );
  assert.deepEqual(bootRecord(r), levelRecord(r, false));
  r.platform.emit('visible');
  assert.deepEqual(run.status.get(), { kind: 'paused', reasons: ['hidden'] });
  assert.deepEqual(await resumeInGesture(r, run), [
    { kind: 'running' },
    'running',
  ]);
});

void test('a pause drops the taps given meanwhile and the one that resumes, counted on the debug handle, then the run goes on from the tick it froze at, logging only the taps given while it ran', async () => {
  const { r, run, zero } = await started();
  play(r.platform, 60, zero + 600, taps(zero));
  const frozen = run.log().end;
  run.pause();
  r.platform.press('L', zero + 700);
  play(r.platform, 60, zero + 1500);
  assert.equal(run.log().end, frozen);
  r.context.gesture(() => {
    r.platform.press('R', r.platform.frames.ms);
    run.resume();
  });
  play(r.platform, 60, zero + 1600);
  const log = run.log();
  const hit = taps(zero)[0]?.[1];
  assert.deepEqual(
    [log.inputs, log.end, r.kiln.current?.dropped()],
    [[[60, hit]], frozen + 12, 2],
  );
});

void test('pagehide marks the exit clean, and a back-forward restore finds the context lost meanwhile and keeps the run paused for it too', async () => {
  const { r, run } = await started();
  r.platform.emit('hidden');
  r.platform.emit('pagehide');
  assert.equal(bootRecord(r).clean, true);
  r.render.lose();
  r.platform.emit('restored');
  assert.deepEqual(run.status.get(), {
    kind: 'paused',
    reasons: ['hidden', 'context-lost'],
  });
  run.resume();
  assert.equal(run.status.get().kind, 'paused');
  r.render.restore();
  run.resume();
  assert.deepEqual(run.status.get(), { kind: 'running' });
});

void test('an interrupted audio device pauses the run until resume inside a gesture, which starts the context again', async () => {
  const { r, run } = await started();
  r.context.interrupt();
  await r.context.settle();
  assert.deepEqual(run.status.get(), {
    kind: 'paused',
    reasons: ['audio-interrupted'],
  });
  assert.deepEqual(await resumeInGesture(r, run), [
    { kind: 'running' },
    'running',
  ]);
});

void test('a lost context pauses the run, a restore leaves it paused until resume, and a GPU failure fails it without retry after banking the save', async () => {
  const { r, run } = await started();
  r.render.lose();
  assert.deepEqual(run.status.get(), {
    kind: 'paused',
    reasons: ['context-lost'],
  });
  r.render.recreate();
  assert.deepEqual(run.status.get(), {
    kind: 'paused',
    reasons: ['context-lost'],
  });
  run.resume();
  assert.deepEqual(run.status.get(), { kind: 'running' });
  r.render.lose();
  r.render.fail('restore threw twice');
  assert.deepEqual(run.status.get(), {
    kind: 'failed',
    error: 'gpu',
    retry: false,
    detail: 'the GPU failed twice within a minute',
  });
  assert.equal(
    r.platform.kv.stored.get(SAVE),
    '{"version":2,"data":{"best":0,"plays":0}}',
  );
});

void test('a frame after a gap over a second pauses the run for a stall instead of catching up', async () => {
  const { r, run, zero } = await started();
  play(r.platform, 60, zero + 100);
  r.platform.frame(zero + 2200);
  assert.deepEqual(
    [run.status.get(), run.log().end],
    [{ kind: 'paused', reasons: ['stall'] }, 12],
  );
});

void test('an immediate settlement counts a missed save before adding the current play and reports the combined total', async () => {
  const { r, run, zero } = await started(game([], { banking: 'immediate' }));
  r.platform.kv.stored.set(SAVE, '{"version":2,"data":{"best":12,"plays":5}}');
  play(r.platform, 60, zero + 4000, taps(zero));
  assert.deepEqual(run.save.get(), { best: 12, plays: 6 });
  assert.equal(
    r.platform.kv.stored.get(SAVE),
    '{"version":2,"data":{"best":12,"plays":6}}',
  );
  run.dispose();
});

void test('a perfect run ends on the result screen with the save banked once, Again starts the same level over on fresh level scope with the presenters reset, and dispose frees the run', async () => {
  const journal: ProbeCall[] = [];
  const probe = new MetronomeProbe('probe', journal);
  const { r, run, zero } = await started(game([probe]));
  r.render.scope('level').own({ label: 'level art', dispose: () => undefined });
  play(r.platform, 60, zero + 4000, taps(zero));
  assert.deepEqual(
    [run.status.get(), run.screen.get(), run.save.get(), bootRecord(r)],
    [
      { kind: 'ended' },
      'result',
      { best: 8, plays: 1 },
      { token: null, clean: true, crashes: 0 },
    ],
  );
  run.restart(O);
  assert.deepEqual([run.screen.get(), r.render.live('level')], ['play', []]);
  assert.deepEqual(await settled(run), { kind: 'running' });
  assert.deepEqual(
    journal.filter((call) => call.hook === 'reset'),
    [{ probe: 'probe', hook: 'reset', tick: 0 }],
  );
  run.dispose();
  assert.deepEqual(
    [
      run.status.get(),
      run.screen.get(),
      r.render.live('run'),
      journal.at(-1),
      r.platform.kv.stored.get(SAVE),
    ],
    [
      { kind: 'disposed' },
      'title',
      [],
      { probe: 'probe', hook: 'dispose' },
      '{"version":2,"data":{"best":8,"plays":1}}',
    ],
  );
});

void test('a commanded tap lands untimed on the tick of the next frame, and a replay plays the bot log to the same log while live presses are ignored', async () => {
  const { r, run, zero } = await started();
  play(r.platform, 60, zero + 490);
  run.command({ type: 'tap', lane: 'R' });
  play(r.platform, 60, zero + 510);
  assert.deepEqual(run.log().inputs, [[60, 'R']]);
  const bot = playSim(metronomeSim, {
    options: O,
    bot: metronomeBot,
    until: (s) => s.endedAt !== null,
    maxTicks: 1000,
  });
  const replay = r.host.start(game(), O, bot.log);
  await settled(replay);
  const from = r.platform.frames.ms;
  play(r.platform, 60, from + 4000, [[from + 500, 'L']]);
  assert.deepEqual(
    [replay.log(), replay.status.get()],
    [bot.log, { kind: 'ended' }],
  );
  assert.equal(run.status.get().kind, 'disposed');
});

void test('presenters tick with each tick and its events, frame after, and draw view randomness from stream(seed, view:label, tick, keys)', async () => {
  const draws: number[] = [];
  const ticks: number[] = [];
  const view: Presenter<MetronomeTypes> = {
    name: 'view',
    tick: (_s, events, t) => {
      ticks.push(t.tick, events.length);
      if (t.tick === 1) draws.push(nextRandom(t.rng('spark', 3)));
    },
    frame: () => undefined,
    dispose: () => undefined,
  };
  const r = rig();
  const run = r.host.start(game([], { scene: () => [view] }), O);
  await settled(run);
  r.platform.frame(r.platform.frames.ms + 20);
  const seed = hashSeed(stateHash(O));
  assert.deepEqual(ticks, [0, 1, 1, 0, 2, 0]);
  assert.deepEqual(draws, [nextRandom(stream(seed, 'view:spark', 1, 3))]);
});

void test('a page that died mid-level offers that level at the next boot, a second death in a row forces tier 3, and ten seconds of play clear the count', async () => {
  const kv = new FakeKv();
  const boot = async () => {
    const r = rig({ stored: Object.fromEntries(kv.stored) });
    const run = r.host.start(game(), O);
    await settled(run);
    for (const [key, text] of r.platform.kv.stored) kv.stored.set(key, text);
    return { r, run };
  };
  const first = await boot();
  assert.equal(first.r.host.resumed, null);
  const second = await boot();
  assert.deepEqual(second.r.host.resumed, {
    game: 'metronome',
    rules: 1,
    payload: { seed: 7, level: 1 },
    atMs: first.r.wall.ms,
  });
  assert.equal(
    openBoot(new FakeKv(Object.fromEntries(kv.stored)), first.r.wall.ms).plan
      .tier3,
    true,
  );
  const third = await boot();
  assert.equal(bootRecord(third.r).crashes, 2);
  play(third.r.platform, 60, third.r.platform.frames.ms + 10_000);
  assert.equal(bootRecord(third.r).crashes, 0);
});

void test('the run plays the hit cue and the ahead beat cue once each on the unlocked device, and settles the ui snapshot only when it changes', async () => {
  const { r, run, zero } = await started();
  const before = run.ui.get();
  play(r.platform, 60, zero + 400);
  assert.equal(run.ui.get(), before);
  play(r.platform, 60, zero + 600, taps(zero));
  assert.deepEqual(
    [r.context.started.length, run.ui.get()],
    [2, { hits: 1, misses: 0, left: 7 }],
  );
});
