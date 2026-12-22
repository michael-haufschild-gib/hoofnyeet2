import assert from 'node:assert/strict';
import test from 'node:test';
import { setImmediate } from 'node:timers/promises';
import { game, play, rig, settled } from './support/rig.ts';

const O = { seed: 7, level: 1 } as const;

void test('a fully retired report stops its own live log, keeps the last sound and services resizes before Again', async (t) => {
  const { host, render, platform, context } = rig();
  t.after(() => host.dispose());
  const frames = platform.frames;
  let settledReport = false;
  let calls = 0;
  const run = host.start(
    game([], {
      clock: 'audio',
      scene: () => [
        {
          name: 'final',
          frame() {
            calls++;
            return settledReport ? 'retired' : undefined;
          },
          dispose() {},
        },
      ],
    }),
    O,
  );
  await settled(run);
  context.gesture(() => platform.input.gesture('pointerdown'));
  await context.settle();
  play(platform, 60, frames.ms + 5500);
  assert.equal(run.status.get().kind, 'ended');
  settledReport = true;
  platform.frame();
  const before = run.log();
  const views = calls;
  assert.equal(frames.listening, 0);
  play(platform, 120, frames.ms + 10000);
  assert.equal(host.audio.device.state, 'running');
  platform.resize({ width: 844, height: 390 });
  platform.frame();
  assert.deepEqual(
    [calls, render.view?.width, frames.listening],
    [views, 844, 0],
  );
  assert.deepEqual(run.log(), before);
  settledReport = false;
  context.gesture(() => run.restart(O));
  await settled(run);
  play(platform, 60, frames.ms + 500);
  assert.deepEqual([frames.listening, run.log().end], [1, 60]);
});

void test('after a restart and a return to the title, a fresh run on the same host loads and plays its first second', async () => {
  const r = rig();
  const run = r.host.start(game(), O);
  await settled(run);
  run.pause();
  run.restart(O);
  assert.deepEqual(await settled(run), { kind: 'running' });
  run.dispose();

  const next = r.host.start(game(), { seed: 8, level: 1 });
  assert.deepEqual(await settled(next), { kind: 'running' });
  play(r.platform, 60, r.platform.frames.ms + 1000);
  assert.equal(next.log().end, 120);
  r.host.dispose();
});

void test('an upload finishing after the host replaced its run leaves the new level as the only one warmed', async () => {
  const r = rig();
  r.render.uploads.hold = true;
  const first = r.host.start(game([], { groups: () => ['level'] }), O);
  await setImmediate();
  assert.deepEqual(r.render.uploads.calls, [['level', true]]);
  const next = r.host.start(game([], { groups: () => [] }), O);
  assert.deepEqual(await settled(next), { kind: 'running' });
  r.render.uploads.release();
  await setImmediate();
  assert.deepEqual([first.status.get().kind, r.render.warms], ['disposed', 1]);
  r.host.dispose();
});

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

void test('losing the context during play keeps stamped input and Again running silently without bypassing pause', async (t) => {
  const { host, context, platform } = rig();
  t.after(() => host.dispose());
  const run = host.start(game([], { clock: 'audio' }), O);
  await settled(run);
  context.gesture(() => platform.input.gesture('pointerdown'));
  await context.settle();
  const zero = platform.frames.ms;
  play(platform, 60, zero + 1000);
  assert.equal(run.log().end, 120);
  await context.close();
  await context.settle();
  const voices = context.started.length;
  play(platform, 60, zero + 2000, [[zero + 1500, 'L']]);
  assert.deepEqual([run.log().end, run.log().inputs], [240, [[180, 'L']]]);
  run.pause();
  play(platform, 60, zero + 3000);
  assert.equal(run.log().end, 240);
  run.resume();
  play(platform, 60, zero + 5500);
  assert.deepEqual(run.status.get(), { kind: 'ended' });
  run.restart(O);
  assert.deepEqual(await settled(run), { kind: 'running' });
  play(platform, 60, zero + 6500);
  assert.equal(run.log().end, 120);
  assert.equal(host.audio.device.state, 'closed');
  assert.equal(context.started.length, voices);
});

void test('Start Over stores a paused attempt before its next load and a pagehide during that load cannot store it twice', async () => {
  const r = rig();
  const reasons: string[] = [];
  const run = r.host.start(
    game([], {
      groups: () => [],
      settle: (save, state, why) => {
        reasons.push(why);
        return { ...save, best: state.tick };
      },
    }),
    O,
  );
  await settled(run);
  play(r.platform, 60, r.platform.frames.ms + 1000);
  const tick = run.log().end;
  assert.equal(tick, 120);
  run.pause();
  assert.deepEqual(reasons, []);
  run.restart(O);
  assert.equal(run.status.get().kind, 'loading');
  r.platform.emit('pagehide');
  assert.deepEqual(reasons, ['quit']);
  assert.equal(
    r.platform.kv.stored.get('kiln:metronome:save'),
    '{"version":2,"data":{"best":120,"plays":0}}',
  );
  r.host.dispose();
});
