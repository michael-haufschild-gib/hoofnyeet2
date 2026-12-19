import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { AudioEngine } from '../../../../packages/audio/src/index';
import {
  createBudget,
  DEVICE_BUDGETS,
} from '../../../../packages/core/src/index';
import {
  FakeAudioContext,
  FakeFrames,
  FakeHaptics,
} from '../../../../packages/testkit/src/index';
import { FuryAudio } from '../../src/audio/audio';
import type { AudioId } from '../../src/audio/ids';

async function hall(t: TestContext, corruptFirst = false) {
  const requests: string[] = [];
  t.mock.method(globalThis, 'fetch', async (url: unknown) => {
    requests.push(String(url));
    return new Response(
      new Uint8Array(corruptFirst && requests.length === 1 ? 0 : 192),
    );
  });
  const frames = new FakeFrames(1000);
  const context = new FakeAudioContext({ page: frames, autoplay: 'allowed' });
  const engine = new AudioEngine({
    createContext: () => context,
    budget: createBudget(DEVICE_BUDGETS.mobile),
    voices: { music: 2, sfx: 16, ui: 2 },
  });
  const audio = new FuryAudio(engine, { frames, haptics: new FakeHaptics() });
  await context.settle();
  t.after(() => engine.dispose());
  const held = (...ids: AudioId[]) =>
    ids.filter((id) => engine.sounds.buffer(id) !== null);
  return { requests, context, engine, audio, held };
}

void test('the next field downloads during the fight but waits for travel to replace the previous loop', async (t) => {
  const { audio, held, requests } = await hall(t);
  const cast: AudioId[] = ['farm', 'boss-act1', 'candy', 'warning'];
  audio.pin(['farm', 'boss-act1']);
  await audio.load(['farm', 'boss-act1', 'warning']);
  await audio.reserve('candy');
  assert.deepEqual(held(...cast), ['farm', 'boss-act1', 'warning']);
  audio.pin(['boss-act1', 'candy']);
  await audio.load(['candy']);
  assert.deepEqual(held(...cast), ['boss-act1', 'candy', 'warning']);
  audio.pin([]);
  assert.deepEqual(held(...cast), ['warning']);
  await audio.load(['farm', 'boss-act1', 'candy']);
  assert.deepEqual(held(...cast), cast);
  assert.equal(requests.length, 4);
});

void test('leaving during native decode retires that song and preserves the alert and the title return', async (t) => {
  const { audio, held, context, requests } = await hall(t);
  audio.pin(['farm', 'boss-act1']);
  await audio.load(['farm', 'warning']);
  const original = context.decodeAudioData.bind(context);
  context.decodeAudioData = (bytes) => {
    audio.pin([]);
    return original(bytes);
  };
  await audio.load(['boss-act1']);
  assert.deepEqual(held('farm', 'warning', 'boss-act1'), ['warning']);
  context.decodeAudioData = original;
  await audio.load(['barn-burner']);
  assert.deepEqual(held('barn-burner', 'boss-act1'), ['barn-burner']);
  audio.pin(['farm', 'boss-act1']);
  await audio.load(['farm', 'boss-act1']);
  assert.deepEqual(held('barn-burner', 'farm', 'boss-act1'), [
    'farm',
    'boss-act1',
  ]);
  assert.equal(requests.length, 4);
  assert.equal(audio.failures.size, 0);
});

void test('returning to a boss while its decode is still running reuses the one request and result', async (t) => {
  const { audio, held, requests, context } = await hall(t);
  const original = context.decodeAudioData.bind(context);
  const returns: Promise<void>[] = [];
  context.decodeAudioData = (bytes) => {
    audio.pin([]);
    audio.pin(['boss-act1']);
    returns.push(audio.load(['boss-act1']));
    return original(bytes);
  };
  await audio.load(['boss-act1']);
  await Promise.all(returns);
  assert.deepEqual(held('boss-act1'), ['boss-act1']);
  assert.equal(returns.length, 1);
  assert.equal(requests.length, 1);
  assert.equal(audio.failures.size, 0);
});

void test('a broken boss recording downloads again on retry without discarding a good field loop', async (t) => {
  const { audio, held, requests } = await hall(t, true);
  await audio.reserve('boss-act1');
  await audio.reserve('farm');
  await audio.load(['boss-act1']);
  assert.deepEqual([...audio.failures.keys()], ['boss-act1']);
  await audio.load(['boss-act1', 'farm']);
  assert.deepEqual(held('boss-act1', 'farm'), ['boss-act1', 'farm']);
  assert.equal(audio.failures.size, 0);
  assert.equal(requests.length, 3);
});
