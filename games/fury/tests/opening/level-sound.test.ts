import assert from 'node:assert/strict';
import test from 'node:test';
import { setImmediate } from 'node:timers/promises';
import { LOAD_POLICY } from '../../../../packages/assets/src/index';
import { AudioEngine } from '../../../../packages/audio/src/index';
import {
  createBudget,
  DEVICE_BUDGETS,
} from '../../../../packages/core/src/index';
import {
  FakeFrames,
  FakeHaptics,
  FakeLifecycle,
} from '../../../../packages/testkit/src/index';
import { FuryAudio } from '../../src/audio/audio';
import { SPECIAL_RECORDING } from '../../src/audio/cues';
import { levelSounds } from '../../src/audio/stream';
import { createFury } from '../../src/sim/sim';
import { prepareTrip } from '../../src/loads';
import { realmArt } from '../../src/sim/content/realms';
import { checkpointOf } from '../../src/sim/fresh';
import { prepareFury } from '../../src/view/context';
import { openingRoom, soundHall } from './sound-room';

const FARM = { seed: 11, tutorial: true };

void test('a muted level has both loops and every special before entry and reuses them through unmute and Again', async (t) => {
  const { audio, context, engine, held, requests } = await soundHall(t);
  audio.setMix({ music: false, effects: false });
  const leave = audio.menu.open(new FakeLifecycle());
  await audio.titleReady;
  leave();
  const state = createFury(FARM);
  const ids = levelSounds(state);
  const decode = t.mock.method(context, 'decodeAudioData');
  await audio.prepareLevel(state);
  assert.deepEqual(held(...ids), ids);
  const moves = Object.values(SPECIAL_RECORDING);
  assert.deepEqual(held(...moves), moves);
  assert.deepEqual(
    held('farm', 'boss-act1', 'hay-bubble', 'lose', 'barn-burner', 'candy'),
    ['farm', 'boss-act1', 'hay-bubble', 'lose'],
  );
  assert.equal(requests.length, ids.length);
  assert.equal(decode.mock.callCount(), ids.length - 1);
  assert.equal(audio.files.cpuBytesOf('audio'), ids.length * 192);
  audio.music.cue('farm', 1, 0);
  audio.setMix({ music: true, effects: true });
  audio.menu.press();
  audio.music.cue('boss-act1', 1, 0);
  assert.equal(context.started.length, 3);
  assert.equal(context.started[0]?.buffer, engine.sounds.buffer('farm'));
  assert.equal(context.started[1]?.buffer, engine.sounds.buffer('hay-bubble'));
  assert.equal(context.started[2]?.buffer, engine.sounds.buffer('boss-act1'));
  await audio.prepareLevel(createFury(FARM));
  assert.equal(requests.length, ids.length);
  assert.equal(decode.mock.callCount(), ids.length - 1);
});

void test('a title download in progress transfers to both simultaneous starts without a second request or decoder', async (t) => {
  const { audio, requests, context, held } = await soundHall(t);
  const owner = {};
  const signal = new AbortController().signal;
  const path = '/audio/farm.mp3';
  const file = audio.files.loadFile(path, 'audio', { owner, signal });
  const state = createFury(FARM);
  const decode = t.mock.method(context, 'decodeAudioData');
  const first = audio.prepareLevel(state);
  audio.files.release(owner);
  await Promise.all([first, audio.prepareLevel(state)]);
  assert.equal((await file).outcome, 'aborted');
  assert.equal(requests.filter((url) => url === path).length, 1);
  assert.equal(decode.mock.callCount(), levelSounds(state).length);
  assert.deepEqual(held('farm', 'boss-act1', 'kick'), [
    'farm',
    'boss-act1',
    'kick',
  ]);
});

void test('a perk reservation leaves active audio intact and a changed venue reuses recordings without retaining stale PCM', async (t) => {
  const { audio, context, held, requests, engine } = await soundHall(t);
  const first = createFury(FARM);
  const moon = createFury({
    seed: 11,
    resume: { ...first.checkpoint, stop: 4 },
  });
  await audio.prepareLevel(first);
  audio.music.cue('boss-act1', 1, 0);
  const playing = context.started[0];
  const loop = engine.sounds.buffer('boss-act1');
  assert.equal(playing?.buffer, loop);
  await audio.reserve('moon');
  assert.deepEqual(held('farm', 'boss-act1', 'moon', 'cat-slap'), [
    'farm',
    'boss-act1',
    'cat-slap',
  ]);
  assert.equal(audio.files.encoded('/audio/moon.mp3')?.length, 192);
  audio.music.cue(null, 1, 0);
  const fading = playing?.stopAt;
  assert.ok(fading && fading > context.currentTime);
  await audio.prepareLevel(moon);
  assert.equal(playing?.stopAt, fading);
  assert.equal(playing?.buffer, loop);
  assert.deepEqual(held('farm', 'boss-act1', 'moon', 'boss-act2', 'cat-slap'), [
    'moon',
    'boss-act2',
  ]);
  const count = requests.length;
  assert.equal(new Set(requests).size, count);
  await audio.prepareLevel(first);
  assert.deepEqual(held('farm', 'boss-act1', 'cat-slap', 'moon', 'boss-act2'), [
    'farm',
    'boss-act1',
    'cat-slap',
  ]);
  assert.equal(requests.length, count);
  await engine.dispose();
  assert.equal(audio.files.cpuBytesOf('audio'), 0);
  assert.equal(engine.sounds.bytes, 0);
});

void test('a failed boss transfer blocks the level through all loader attempts and Retry only fetches the missing file', async (t) => {
  const { audio, requests, held } = await soundHall(t);
  const state = createFury(FARM);
  const path = '/audio/boss-act1.mp3';
  const request = globalThis.fetch;
  let attempts = 0;
  t.mock.timers.enable({ apis: ['setTimeout'] });
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    if (url === path && attempts++ <= LOAD_POLICY.retries)
      return new Response(null, { status: 404 });
    return request(url);
  });
  const refused = assert.rejects(audio.prepareLevel(state), /boss-act1.mp3/);
  await setImmediate();
  for (const delay of LOAD_POLICY.backoffMs) {
    t.mock.timers.tick(delay);
    await setImmediate();
  }
  await refused;
  assert.equal(attempts, LOAD_POLICY.retries + 1);
  assert.deepEqual(held('farm', 'boss-act1'), ['farm']);
  const count = requests.length;
  await audio.prepareLevel(state);
  assert.deepEqual(requests.slice(count), [path]);
  assert.deepEqual(held('farm', 'boss-act1'), ['farm', 'boss-act1']);
  assert.equal(audio.failures.size, 0);
});

void test('a corrupt encore blocks even a muted level and Retry replaces its compressed recording', async (t) => {
  const { audio, requests, held } = await soundHall(t);
  const state = createFury(FARM);
  const path = '/audio/shellshock.mp3';
  audio.setMix({ music: false, effects: false });
  const request = globalThis.fetch;
  const fail = t.mock.method(globalThis, 'fetch', async (url: string) =>
    url === path ? new Response(new Uint8Array(0)) : request(url),
  );
  await assert.rejects(audio.prepareLevel(state), /shellshock/);
  assert.equal(audio.files.encoded(path), null);
  assert.deepEqual(held('kick', 'shellshock'), ['kick']);
  fail.mock.restore();
  const count = requests.length;
  await audio.prepareLevel(state);
  assert.deepEqual(requests.slice(count), [path]);
  assert.deepEqual(held('kick', 'shellshock'), ['kick', 'shellshock']);
});

void test('a browser without a Web Audio device admits the level silently without requesting recordings', async (t) => {
  const engine = new AudioEngine({
    createContext() {
      throw new Error('No audio device');
    },
    budget: createBudget(DEVICE_BUDGETS.mobile),
    voices: { music: 2, sfx: 16, ui: 2 },
  });
  const audio = new FuryAudio(engine, {
    frames: new FakeFrames(),
    haptics: new FakeHaptics(),
  });
  const fetch = t.mock.method(
    globalThis,
    'fetch',
    async () => new Response(null, { status: 503 }),
  );
  await audio.prepareLevel(createFury(FARM));
  assert.equal(engine.device.state, 'closed');
  assert.equal(fetch.mock.callCount(), 0);
  assert.equal(engine.sounds.bytes, 0);
  await engine.dispose();
});

void test('a boss MP3 arriving after Quit from a failed crossing serves Continue without a second request', async (t) => {
  const { audio, requests, held } = await openingRoom(t, 128);
  const seed = 11;
  const resume = { ...createFury({ seed }).checkpoint, stop: 3 };
  const options = { seed, resume };
  const s = createFury(options);
  const { art } = await prepareFury(audio, options);
  const path = '/audio/boss-act2.mp3';
  const sky = realmArt('moon');
  const request = globalThis.fetch;
  let release: () => void = () => {
    throw new Error('The boss download never started');
  };
  const wait = new Promise<void>((wake) => {
    release = wake;
  });
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const offline = t.mock.method(globalThis, 'fetch', async (url: string) => {
    if (url === sky) return new Response(null, { status: 404 });
    const reply = await request(url);
    if (url === path) await wait;
    return reply;
  });
  try {
    const refused = assert.rejects(
      prepareTrip(art, audio, s),
      /Illustration unavailable/,
    );
    await setImmediate();
    for (const delay of LOAD_POLICY.backoffMs) {
      t.mock.timers.tick(delay);
      await setImmediate();
    }
    await refused;
    assert.equal(requests.filter((url) => url === path).length, 1);
  } finally {
    audio.pin([]);
    art.dispose();
    offline.mock.restore();
    release();
  }
  await setImmediate();
  assert.deepEqual(held('boss-act1', 'boss-act2'), []);
  const trip = await prepareFury(audio, {
    seed,
    resume: checkpointOf(s, 'next'),
  });
  try {
    assert.deepEqual(held('moon', 'boss-act2'), ['moon', 'boss-act2']);
    assert.equal(requests.filter((url) => url === path).length, 1);
  } finally {
    trip.art.dispose();
  }
});
