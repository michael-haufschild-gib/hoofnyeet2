import assert from 'node:assert/strict';
import test from 'node:test';
import { game, play, rig, settled } from './support/rig.ts';

const O = { seed: 7, level: 1 } as const;

/**
 * A run of `O` on the audio clock, unlocked, played to its result screen;
 * then `away` happens to the page or the device, and Again is pressed
 * inside a gesture. The status, the device's state and the ticks 1 s of
 * frames step after that.
 */
async function againAfter(away: 'hidden' | 'interrupted') {
  const r = rig();
  const run = r.host.start(game([], { clock: 'audio' }), O);
  await settled(run);
  r.context.gesture(() => r.platform.input.gesture('pointerdown'));
  await r.context.settle();
  play(r.platform, 60, r.platform.frames.ms + 4500);
  const ended = [run.status.get(), run.screen.get()];
  if (away === 'hidden') {
    r.platform.emit('hidden');
    r.platform.emit('visible');
  } else r.context.interrupt();
  await r.context.settle();
  const before = r.host.audio.device.state;
  r.context.gesture(() => run.restart(O));
  await settled(run);
  await r.context.settle();
  play(r.platform, 60, r.platform.frames.ms + 1000);
  return [
    ended,
    before,
    run.status.get(),
    r.host.audio.device.state,
    run.log().end,
  ];
}

void test('Again on the result screen after the page hid resumes the audio the hide suspended, inside its gesture, so a run on the audio clock steps 120 ticks in the next second', async () => {
  assert.deepEqual(await againAfter('hidden'), [
    [{ kind: 'ended' }, 'result'],
    'suspended',
    { kind: 'running' },
    'running',
    120,
  ]);
});

void test('Again on the result screen after the platform interrupted the audio device starts it again inside its gesture, so a run on the audio clock steps 120 ticks in the next second', async () => {
  assert.deepEqual(await againAfter('interrupted'), [
    [{ kind: 'ended' }, 'result'],
    'interrupted',
    { kind: 'running' },
    'running',
    120,
  ]);
});
