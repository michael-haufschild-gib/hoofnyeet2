import assert from 'node:assert/strict';
import test from 'node:test';
import { setImmediate as idle } from 'node:timers/promises';
import { connectPlayables } from '../src/playables/environment.ts';

function portal(paused = false) {
  const hooks = new Map();
  const calls = [];
  const on = (kind) => (callback) => {
    assert.equal(hooks.has(kind), false);
    hooks.set(kind, callback);
    if (kind === 'pause' && paused) callback();
    return () => hooks.delete(kind);
  };
  let enabled = false;
  const sdk = {
    IN_PLAYABLES_ENV: true,
    game: {
      firstFrameReady: () => calls.push('frame'),
      gameReady: () => calls.push('interactive'),
      async loadData() {
        calls.push('read');
        return 'v20';
      },
      async saveData(data) {
        calls.push(data);
      },
    },
    system: {
      onPause: on('pause'),
      onResume: on('resume'),
      onAudioEnabledChange: on('audio'),
      isAudioEnabled: () => enabled,
    },
  };
  function audio(value, notify = true) {
    enabled = value;
    if (notify) hooks.get('audio')(value);
  }
  return {
    sdk,
    hooks,
    calls,
    audio,
    pause: () => hooks.get('pause')(),
    resume: () => hooks.get('resume')(),
  };
}

void test('an embedded session reports one visible loading frame before one interactive title, even on repeated retries', () => {
  const p = portal();
  const app = connectPlayables(p.sdk);
  assert.deepEqual([...p.hooks.keys()], ['pause', 'resume', 'audio']);
  assert.deepEqual(p.calls, ['frame']);
  p.pause();
  app.interactive();
  assert.deepEqual(p.calls, ['frame']);
  p.resume();
  p.resume();
  app.interactive();
  assert.deepEqual(p.calls, ['frame', 'interactive']);
  app.close();
  app.close();
  assert.equal(p.hooks.size, 0);
});

void test('a pause delivered at registration defers the initial frame, cloud and later dispatch until the SDK resumes', async () => {
  const p = portal(true);
  const app = connectPlayables(p.sdk);
  const read = app.cloud.loadData();
  await Promise.resolve();
  assert.equal(app.lifecycle.visibility, 'hidden');
  assert.deepEqual(p.calls, []);
  p.resume();
  assert.equal(await read, 'v20');
  assert.deepEqual(p.calls, ['frame', 'read']);
  p.pause();
  const write = app.cloud.saveData('milestone');
  p.resume();
  p.pause();
  await Promise.resolve();
  await Promise.resolve();
  assert.deepEqual(p.calls, ['frame', 'read']);
  p.resume();
  await write;
  assert.deepEqual(p.calls, ['frame', 'read', 'milestone']);
  app.close();
});

void test('cloud completion during an interruption cannot advance the title or save when the page closes', async () => {
  const p = portal();
  const app = connectPlayables(p.sdk);
  const read = app.cloud.loadData().then(() => app.interactive());
  p.pause();
  const next = app.cloud.saveData('invalid');
  await Promise.resolve();
  await Promise.resolve();
  app.close();
  await assert.rejects(Promise.race([read, idle()]), /Player closed/);
  await assert.rejects(next, /Player closed/);
  assert.deepEqual(p.calls, ['frame', 'read']);
});

void test('the SDK gate keeps audio silent until permitted and rechecks a missed mute on resume without changing preferences', () => {
  const p = portal();
  const app = connectPlayables(p.sdk);
  const { sound } = app;
  const life = [];
  app.lifecycle.on((event) => life.push(event));
  const state = () => [sound.availability.get(), sound.output.get()];
  sound.preference(true, true);
  assert.deepEqual(state(), ['unavailable', false]);
  p.audio(true);
  assert.deepEqual(state(), ['on', true]);
  p.pause();
  p.pause();
  assert.deepEqual(state(), ['unavailable', false]);
  p.audio(false);
  p.audio(true);
  assert.deepEqual(state(), ['unavailable', false]);
  p.audio(false, false);
  p.resume();
  assert.deepEqual(state(), ['unavailable', false]);
  assert.deepEqual(life, ['hidden', 'visible']);
  p.audio(true);
  assert.deepEqual(state(), ['on', true]);
  app.close();
  assert.equal(sound.output.get(), false);
});

void test('missing host access and a failed audio subscription never expose a ready game or a dangling listener', () => {
  const p = portal();
  assert.throws(
    () => connectPlayables({ ...p.sdk, IN_PLAYABLES_ENV: false }),
    /Open this edition/,
  );
  assert.equal(p.hooks.size, 0);
  p.sdk.system.onAudioEnabledChange = () => {
    throw new Error('denied');
  };
  assert.throws(() => connectPlayables(p.sdk), /denied/);
  assert.deepEqual(p.calls, []);
  assert.equal(p.hooks.size, 0);
});

void test('a hung Playables read offers recovery after twelve active seconds and a later reply never counts as a save', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const p = portal();
  const late = Promise.withResolvers();
  const load = p.sdk.game.loadData.bind(p.sdk.game);
  p.sdk.game.loadData = () => {
    p.calls.push('held');
    return late.promise;
  };
  const session = connectPlayables(p.sdk);
  const read = session.cloud.loadData();
  let answer = 'pending';
  const result = read.then(
    () => {
      answer = 'ready';
    },
    (error) => {
      answer = error.message;
    },
  );
  t.mock.timers.tick(9000);
  p.pause();
  t.mock.timers.tick(50000);
  p.resume();
  t.mock.timers.tick(11999);
  await idle();
  assert.equal(answer, 'pending');
  assert.deepEqual(p.calls, ['frame', 'held']);
  t.mock.timers.tick(1);
  await Promise.race([result, idle()]);
  assert.equal(answer, 'Save still unavailable');
  p.sdk.game.loadData = load;
  assert.equal(await session.cloud.loadData(), 'v20');
  late.resolve('old');
  await Promise.resolve();
  assert.deepEqual(p.calls, ['frame', 'held', 'read']);
  session.close();
});

void test('closing a held SDK read releases the timer and rejects the abandoned title', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const p = portal();
  const held = Promise.withResolvers();
  p.sdk.game.loadData = () => held.promise;
  const session = connectPlayables(p.sdk);
  const read = session.cloud.loadData();
  p.pause();
  session.close();
  await assert.rejects(Promise.race([read, idle()]), /Player closed/);
  t.mock.timers.tick(60000);
  held.resolve('ignored');
  assert.deepEqual(p.calls, ['frame']);
  assert.equal(p.hooks.size, 0);
});
