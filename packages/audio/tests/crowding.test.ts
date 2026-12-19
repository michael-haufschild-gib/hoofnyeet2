import assert from 'node:assert/strict';
import test from 'node:test';
import { FakeAudioBuffer, gainOf, mixing, voice } from './support/rig.ts';

async function crowd(sfx: number) {
  const rig = await mixing({ music: 2, sfx, ui: 4 });
  rig.buffers.set('kick', new FakeAudioBuffer(1, 4800, 48_000));
  rig.page.frame(1500);
  return rig;
}

void test('a boot landing on a crowded splat cancels the fresh attack and lets the previous tail fade', async () => {
  const { page, context, applier, mixer } = await crowd(16);
  mixer.latencyS = 416 / context.sampleRate;
  const splat = (key: string) =>
    voice(key, 0, { cue: 'splat', priority: 1, gapS: 0.042, max: 1 });
  applier.play(splat('first'));
  for (let i = 0; i < 15; i += 1)
    applier.play(voice('impact' + i, 0, { priority: 2 }));
  page.frame(1550);
  applier.play(splat('second'));
  assert.equal(applier.count('sfx'), 16);
  assert.equal(applier.play(voice('boot', 0, { priority: 3 })), 'started');
  const fresh = context.started.at(-2);
  assert.deepEqual(
    [fresh?.startAt, fresh?.stopAt, fresh?.outputs.length],
    [0.55 + 128 / context.sampleRate, 0.55, 0],
  );
  assert.equal(context.started[0]?.stopAt, 0.555 + mixer.latencyS);
  assert.equal(context.started.at(-1)?.startAt, 0.55);
  assert.equal(applier.count('sfx'), 16);
});

void test('a full bus keeps two fresh splats silent when a hit and a boot take both slots in one block', async () => {
  const { context, applier } = await crowd(3);
  applier.play(voice('bell', 0, { priority: 2 }));
  applier.play(voice('coin', 0, { priority: 0 }));
  applier.play(voice('step', 0, { priority: 0 }));
  for (const cue of ['splat', 'squish'])
    applier.play(voice(cue, 0, { cue, priority: 1, gapS: 0.042, max: 1 }));
  applier.play(voice('hit', 0, { priority: 2 }));
  applier.play(voice('boot', 0, { priority: 3 }));
  assert.deepEqual(
    context.started.slice(3).map((s) => [s.stopAt, s.outputs.length]),
    [
      [0.5, 0],
      [0.5, 0],
      [null, 1],
      [null, 1],
    ],
  );
  assert.equal(applier.count('sfx'), 3);
});

void test('a surviving splat keeps its full attack while a regular hit still starts immediately', async () => {
  for (const priority of [1, 2, 3] as const) {
    const { context, applier } = await crowd(2);
    applier.play(voice('other', 0, { cue: 'other', priority: 2 }));
    applier.play(
      voice('fresh', 0, { priority, gain: 0.72, gapS: 0.042, max: 1 }),
    );
    const fresh = context.started[1];
    assert.deepEqual(
      [
        fresh?.startAt,
        fresh?.offset,
        gainOf(fresh).gain.value,
        gainOf(fresh).gain.events,
      ],
      [priority === 1 ? 0.5 + 128 / context.sampleRate : 0.5, 0, 0.72, []],
    );
  }
});

void test('an uncrowded splat, a scheduled splat and a single-slot probe keep their original start times', async () => {
  const splat = (key: string, when: number) =>
    voice(key, when, { cue: key, priority: 1, max: 1 });
  const { context, applier } = await crowd(2);
  assert.equal(applier.play(splat('now', 0)), 'started');
  assert.equal(applier.play(splat('soon', 0.501)), 'scheduled');
  assert.deepEqual(
    context.started.map((s) => s.startAt),
    [0.5, 0.501],
  );
  const probe = await crowd(1);
  assert.equal(probe.applier.play(splat('probe', 0)), 'started');
  assert.equal(probe.context.started[0]?.startAt, 0.5);
});
