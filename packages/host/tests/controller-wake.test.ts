import assert from 'node:assert/strict';
import test from 'node:test';
import { game, play, rig, settled } from './support/rig.ts';

const O = { seed: 7, level: 1 } as const;

async function playing(refusal: 'wait' | 'reject') {
  const r = rig({ refusal });
  const { host, platform, context } = r;
  const run = host.start(
    game([], { clock: 'audio', input: { pad: { 4: 'L', 5: 'R' } } }),
    O,
  );
  await settled(run);
  const { input, frames } = platform;
  const unlock = async () => {
    context.gesture(() => input.gesture('pointerup'));
    await context.settle();
  };
  const press = (button: number) => {
    input.samplePad([button], frames.ms);
    input.samplePad([], frames.ms);
  };
  const advance = (ms: number) => play(platform, 60, frames.ms + ms);
  await unlock();
  advance(200);
  assert.equal(run.log().end, 24);
  return { ...r, run, press, advance, unlock };
}

for (const refusal of ['wait', 'reject'] as const) {
  void test(`controller Resume after playback keeps both shoulder taps and joins audio without a jump under ${refusal} policy`, async (t) => {
    const { host, run, context, press, advance, unlock, kiln } =
      await playing(refusal);
    t.after(() => host.dispose());
    run.pause();
    await context.settle();
    advance(300);
    assert.deepEqual([run.log().end, context.state], [24, 'suspended']);
    run.resume();
    await context.settle();
    advance(300);
    press(4);
    advance(300);
    press(5);
    advance(400);
    assert.deepEqual(
      [run.status.get().kind, host.audio.device.state, run.log().end],
      ['running', 'suspended', 144],
    );
    assert.deepEqual(run.log().inputs, [
      [61, 'L'],
      [97, 'R'],
    ]);
    assert.equal(kiln.current?.dropped(), 0);
    await unlock();
    advance(500);
    assert.deepEqual(
      [host.audio.device.state, run.log().end, run.log().inputs],
      [
        'running',
        204,
        [
          [61, 'L'],
          [97, 'R'],
        ],
      ],
    );
  });
}

void test('a hide during silent play after an interruption holds every tick until a second explicit Resume', async (t) => {
  const { host, platform, run, context, unlock, advance } =
    await playing('reject');
  t.after(() => host.dispose());
  context.interrupt();
  await context.settle();
  advance(500);
  assert.deepEqual(run.status.get(), {
    kind: 'paused',
    reasons: ['audio-interrupted'],
  });
  assert.equal(run.log().end, 24);
  run.resume();
  await context.settle();
  advance(500);
  assert.equal(run.log().end, 84);
  platform.emit('hidden');
  run.resume();
  platform.emit('visible');
  await unlock();
  advance(500);
  assert.deepEqual(
    [run.status.get(), run.log().end, context.state],
    [{ kind: 'paused', reasons: ['hidden'] }, 84, 'suspended'],
  );
  run.resume();
  await context.settle();
  advance(500);
  assert.equal(run.log().end, 144);
});

void test('controller Again starts from zero while blocked and preserves the input queued just before activation', async (t) => {
  const { host, run, context, unlock, advance, press, kiln } =
    await playing('wait');
  t.after(() => host.dispose());
  run.pause();
  await context.settle();
  advance(250);
  run.restart(O);
  await settled(run);
  assert.equal(run.log().end, 0);
  advance(250);
  press(4);
  await unlock();
  advance(250);
  assert.deepEqual(
    [run.log().end, run.log().inputs, kiln.current?.dropped()],
    [60, [[31, 'L']], 0],
  );
});

void test('a gesture Resume settled before the next frame keeps the same exact tick boundary as a controller wake', async (t) => {
  const { host, run, context, press, advance } = await playing('wait');
  t.after(() => host.dispose());
  run.pause();
  await context.settle();
  advance(300);
  context.gesture(() => run.resume());
  await context.settle();
  advance(300);
  press(4);
  advance(100);
  assert.deepEqual(run.log().inputs, [[61, 'L']]);
});

void test('controller Resume from tick 60 stamps a tap exactly 600 ms later on 133 regardless of page uptime', async (t) => {
  const { host, run, context, press, advance } = await playing('reject');
  t.after(() => host.dispose());
  advance(300);
  assert.equal(run.log().end, 60);
  context.interrupt();
  await context.settle();
  advance(300);
  run.resume();
  await context.settle();
  advance(600);
  press(5);
  advance(400);
  assert.deepEqual([run.log().end, run.log().inputs], [180, [[133, 'R']]]);
});
