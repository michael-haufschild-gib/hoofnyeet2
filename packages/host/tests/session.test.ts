import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { encodeSave } from '@kiln/core';
import { metronome, metronomeTaps } from '../../testkit/src/index.ts';
import { BOOT_SCHEMA } from '../src/boot.ts';
import type { ResumeToken } from '../src/index.ts';
import {
  game,
  MetronomeProbe,
  play,
  rig,
  type Rig,
  settled,
  type Tap,
} from './support/rig.ts';

const O = { seed: 7, level: 1 } as const;
const SAVE = metronome.save.key;

// Host boot owns its one read and write before the player chooses a run.
function watchStorage(t: TestContext, { platform }: Rig) {
  const kv = platform.kv;
  const reads = t.mock.method(kv, 'get');
  const writes = t.mock.method(kv, 'set');
  const removes = t.mock.method(kv, 'remove');
  const watchers = t.mock.method(kv, 'watch');
  return () => {
    assert.equal(reads.mock.callCount(), 0);
    assert.equal(writes.mock.callCount(), 0);
    assert.equal(removes.mock.callCount(), 0);
    assert.equal(watchers.mock.callCount(), 0);
  };
}

function hitBeats(r: Rig, ms: number) {
  const zero = r.platform.frames.ms;
  const taps: Tap[] = metronomeTaps(O).map(([s, lane]) => [
    zero + s * 1000,
    lane,
  ]);
  play(r.platform, 60, zero + ms, taps);
}

void test('a session ignores saved and external progress and leaves boot recovery to the next regular run', async (t) => {
  const token: ResumeToken = {
    game: metronome.id,
    rules: 1,
    payload: O,
    atMs: 50,
  };
  const stored = {
    [SAVE]: encodeSave(metronome.save, { best: 6, plays: 20 }),
    [BOOT_SCHEMA.key]: encodeSave(BOOT_SCHEMA, {
      token,
      clean: false,
      crashes: 1,
    }),
  };
  const r = rig({ stored, wallMs: 100 });
  t.after(() => r.host.dispose());
  const untouched = watchStorage(t, r);
  const resume = t.mock.fn(metronome.resume);
  const run = r.host.start(game([], { banking: 'session', resume }), O);
  assert.deepEqual(await settled(run), { kind: 'running' });
  assert.deepEqual(run.save.get(), { best: 0, plays: 0 });
  const peer = { best: 7, plays: 21 };
  r.platform.kv.external(SAVE, encodeSave(metronome.save, peer));
  assert.deepEqual(run.save.get(), { best: 0, plays: 0 });
  play(r.platform, 60, r.platform.frames.ms + 10_000);
  assert.equal(run.log().end, 1200);
  assert.deepEqual(run.save.get(), { best: 0, plays: 1 });
  r.platform.emit('pagehide');
  r.platform.emit('restored');
  run.dispose();
  assert.equal(resume.mock.callCount(), 0);
  untouched();
  assert.deepEqual(r.host.resumed, token);
  assert.equal(
    r.platform.kv.stored.get(BOOT_SCHEMA.key),
    encodeSave(BOOT_SCHEMA, { token: null, clean: true, crashes: 2 }),
  );

  const regular = r.host.start(game(), O);
  await settled(regular);
  assert.deepEqual(regular.save.get(), peer);
  const edited = { best: 7, plays: 22 };
  r.platform.kv.external(SAVE, encodeSave(metronome.save, edited));
  assert.deepEqual(regular.save.get(), edited);
  hitBeats(r, 4000);
  assert.equal(
    r.platform.kv.stored.get(SAVE),
    encodeSave(metronome.save, { best: 8, plays: 23 }),
  );
});

void test('a cold session plays audio and haptics, banks on hide and Again, and a new session starts fresh', async (t) => {
  const r = rig();
  const untouched = watchStorage(t, r);
  const fresh = t.mock.fn(() => metronome.save.fresh());
  const def = game([], {
    banking: 'session',
    save: { ...metronome.save, fresh },
    outcome: (event) => (event.type === 'end' ? 'death' : null),
    cues: {
      ...metronome.cues,
      on: { hit: { sound: 'coin', hapticMs: 8 } },
      named: { tick: { sound: 'coin', bus: 'music' } },
    },
  });
  const run = r.host.start(def, O);
  await settled(run);
  r.context.gesture(() => r.platform.input.gesture('pointerdown'));
  await r.context.settle();
  hitBeats(r, 600);
  assert.deepEqual(r.platform.haptics.pulses, [8]);
  assert.equal(r.context.started.length, 2);
  r.platform.emit('hidden');
  await r.context.settle();
  assert.deepEqual(run.status.get(), { kind: 'paused', reasons: ['hidden'] });
  assert.deepEqual(run.save.get(), { best: 1, plays: 0 });
  r.platform.emit('visible');
  r.context.gesture(() => run.resume());
  await r.context.settle();
  run.restart(O);
  await settled(run);
  assert.deepEqual(run.save.get(), { best: 1, plays: 0 });
  hitBeats(r, 4000);
  assert.equal(run.status.get().kind, 'ended');
  run.restart(O);
  await settled(run);
  assert.deepEqual(run.save.get(), { best: 8, plays: 1 });
  const next = r.host.start(def, O);
  r.platform.emit('pagehide');
  assert.deepEqual(await settled(next), {
    kind: 'paused',
    reasons: ['hidden'],
  });
  assert.deepEqual(next.save.get(), { best: 0, plays: 0 });
  assert.equal(fresh.mock.callCount(), 2);
  r.platform.emit('restored');
  r.context.gesture(() => next.resume());
  await r.context.settle();
  hitBeats(r, 600);
  r.host.dispose();
  assert.deepEqual(next.save.get(), { best: 1, plays: 0 });
  assert.equal(r.platform.kv.stored.has(SAVE), false);
  untouched();
});

void test('a failed session frame banks hits in memory and retries without opening a store', async (t) => {
  const r = rig();
  const untouched = watchStorage(t, r);
  const boom = new MetronomeProbe('boom', [], 31);
  const run = r.host.start(game([boom], { banking: 'session' }), O);
  await settled(run);
  hitBeats(r, 600);
  assert.equal(run.status.get().kind, 'failed');
  assert.deepEqual(run.save.get(), { best: 1, plays: 0 });
  r.platform.emit('pagehide');
  r.platform.emit('restored');
  run.restart(O);
  assert.deepEqual(await settled(run), { kind: 'running' });
  assert.deepEqual(run.save.get(), { best: 1, plays: 0 });
  r.host.dispose();
  untouched();
});
