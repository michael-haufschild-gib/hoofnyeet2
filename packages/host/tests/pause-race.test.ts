import assert from 'node:assert/strict';
import test from 'node:test';
import { metronomeTaps } from '../../testkit/src/index.ts';
import { game, play, rig, settled, type Tap } from './support/rig.ts';

const O = { seed: 7, level: 1 } as const;

async function liveRun(gesture: 'keydown' | 'pointerup') {
  const r = rig();
  const run = r.host.start(game([], { clock: 'audio' }), O);
  await settled(run);
  r.context.gesture(() => r.platform.input.gesture(gesture));
  await r.context.settle();
  return { r, run };
}

function assertHidden({ r, run }: Awaited<ReturnType<typeof liveRun>>) {
  assert.deepEqual(
    [run.status.get(), r.host.audio.device.state, r.context.suspendCalls],
    [{ kind: 'paused', reasons: ['hidden'] }, 'suspended', 1],
  );
}

void test("pause() then resume() in one task, while the pause's suspend is still in flight, ends with the device and its context running, and the first beat's hit after it still sounds its cue and the beat tick", async () => {
  const { r, run } = await liveRun('keydown');
  r.context.gesture(() => {
    run.pause();
    run.resume();
  });
  await r.context.settle();
  assert.deepEqual(
    [run.status.get().kind, r.host.audio.device.state, r.context.state],
    ['running', 'running', 'running'],
  );
  const zero = r.platform.frames.ms;
  const taps: Tap[] = metronomeTaps(O).map(([atS, lane]) => [
    zero + atS * 1000,
    lane,
  ]);
  play(r.platform, 60, zero + 600, taps);
  assert.deepEqual(
    [r.context.started.length, run.ui.get()],
    [2, { hits: 1, misses: 0, left: 7 }],
  );
});

void test('a loading hold drops taps, then the next beat lands on the same running audio clock without another gesture', async () => {
  const { r, run } = await liveRun('pointerup');
  const zero = r.platform.frames.ms;
  play(r.platform, 60, zero + 100);
  run.pause('loading');
  r.platform.press('R', zero + 200);
  play(r.platform, 60, zero + 1100);
  await r.context.settle();
  assert.deepEqual(
    [run.log().end, r.kiln.current?.dropped(), r.context.suspendCalls],
    [12, 1, 0],
  );
  run.resume('loading');
  const taps: Tap[] = metronomeTaps(O).map(([atS, lane]) => [
    zero + 1000 + atS * 1000,
    lane,
  ]);
  play(r.platform, 60, zero + 1600, taps);
  assert.deepEqual(
    [run.log().inputs, run.ui.get(), r.context.resumeCalls],
    [[[60, taps[0]?.[1]]], { hits: 1, misses: 0, left: 7 }, 1],
  );
});

void test('a hidden page suspends during loading and the completed load cannot wake it on return or after quit', async () => {
  const { r, run } = await liveRun('pointerup');
  run.pause('loading');
  r.platform.emit('hidden');
  r.platform.emit('visible');
  await r.context.settle();
  run.resume('loading');
  assertHidden({ r, run });
  run.dispose();
  run.resume('loading');
  assert.deepEqual(
    [run.status.get().kind, r.context.resumeCalls],
    ['disposed', 1],
  );
});

async function interruptedLaunch(moment: 'before' | 'loading' | 'recovered') {
  const r = rig();
  r.context.gesture(() => r.platform.input.gesture('touchend'));
  await r.context.settle();
  if (moment === 'before') {
    r.context.interrupt();
    await r.context.settle();
  }
  r.render.uploads.hold = true;
  const run = r.host.start(
    game([], { clock: 'audio', groups: () => ['level'] }),
    O,
  );
  if (moment !== 'before') r.context.interrupt();
  await r.context.settle();
  assert.deepEqual(r.render.uploads.calls, [['level', true]]);
  assert.deepEqual(
    [run.status.get().kind, r.host.audio.device.state],
    ['loading', 'interrupted'],
  );
  if (moment === 'recovered') {
    r.context.endInterruption();
    await r.context.settle();
  }
  const first = settled(run);
  r.render.uploads.release();
  const status = await first;
  if (moment !== 'recovered') {
    assert.deepEqual(status, {
      kind: 'paused',
      reasons: ['audio-interrupted'],
    });
    await r.context.settle();
    play(r.platform, 60, r.platform.frames.ms + 2000);
    assert.deepEqual(
      [run.log().end, r.host.audio.device.state],
      [0, 'suspended'],
    );
    r.context.gesture(() => run.resume());
    await r.context.settle();
  } else assert.deepEqual(status, { kind: 'running' });
  play(r.platform, 60, r.platform.frames.ms + 1000);
  const result = [run.status.get(), r.host.audio.device.state, run.log().end];
  r.host.dispose();
  return result;
}

void test('a call before the game starts opens on pause and the first second after Resume advances 120 ticks', async () => {
  assert.deepEqual(await interruptedLaunch('before'), [
    { kind: 'running' },
    'running',
    120,
  ]);
});

void test('a call during the upload opens on pause and the first second after Resume advances 120 ticks', async () => {
  assert.deepEqual(await interruptedLaunch('loading'), [
    { kind: 'running' },
    'running',
    120,
  ]);
});

void test('an interruption that ends during the upload leaves the first second playable without Resume', async () => {
  assert.deepEqual(await interruptedLaunch('recovered'), [
    { kind: 'running' },
    'running',
    120,
  ]);
});

void test('a run started behind another tab leaves suspended audio asleep and holds tick zero until the player resumes on return', async () => {
  const r = rig();
  await r.host.audio.device.suspend();
  r.platform.emit('hidden');
  const run = r.host.start(game([], { clock: 'audio' }), O);
  await settled(run);
  run.resume();
  await r.context.settle();
  assert.deepEqual(
    [run.status.get(), r.context.resumeCalls],
    [{ kind: 'paused', reasons: ['hidden'] }, 0],
  );
  r.platform.emit('visible');
  r.context.gesture(() => r.platform.input.gesture('pointerdown'));
  await r.context.settle();
  play(r.platform, 60, r.platform.frames.ms + 500);
  assert.deepEqual(
    [run.log().end, r.host.audio.device.state, r.context.resumeCalls],
    [0, 'suspended', 0],
  );
  r.context.gesture(() => run.resume());
  await r.context.settle();
  play(r.platform, 60, r.platform.frames.ms + 1000);
  assert.deepEqual(
    [run.log().end, r.host.audio.device.state, r.context.resumeCalls],
    [120, 'running', 1],
  );
  r.host.dispose();
});

void test('a back-forward restore while a hidden launch loads holds a previously playing device until Resume', async () => {
  const r = rig();
  r.context.gesture(() => r.platform.input.gesture('touchend'));
  await r.context.settle();
  r.platform.emit('pagehide');
  const run = r.host.start(game([], { clock: 'audio' }), O);
  r.platform.emit('restored');
  await settled(run);
  await r.context.settle();
  assertHidden({ r, run });
  r.context.gesture(() => run.resume());
  await r.context.settle();
  assert.deepEqual(
    [run.status.get().kind, r.host.audio.device.state],
    ['running', 'running'],
  );
  r.host.dispose();
});

void test('starting on an already visible page retries a suspended device in a gesture and a later pause still holds the run', async () => {
  const r = rig();
  await r.host.audio.device.suspend();
  r.platform.emit('hidden');
  r.platform.emit('visible');
  const run = r.host.start(game([], { clock: 'audio' }), O);
  await settled(run);
  await r.context.settle();
  assert.deepEqual(
    [run.status.get().kind, r.context.resumeCalls],
    ['running', 1],
  );
  r.context.gesture(() => r.platform.input.gesture('pointerup'));
  await r.context.settle();
  assert.deepEqual(
    [run.status.get().kind, r.host.audio.device.state, r.context.resumeCalls],
    ['running', 'running', 2],
  );
  r.context.gesture(() => run.pause());
  await r.context.settle();
  assert.deepEqual(
    [run.status.get(), r.host.audio.device.state],
    [{ kind: 'paused', reasons: ['user'] }, 'suspended'],
  );
  r.host.dispose();
});
