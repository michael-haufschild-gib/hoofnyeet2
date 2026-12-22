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
  FakeLifecycle,
} from '../../../../packages/testkit/src/index';
import { soundOnFrames } from '../support/sound-page';
import { SPECIAL_RECORDING } from '../../src/audio/cues';
import { levelSounds } from '../../src/audio/stream';
import { nextSpecial } from '../../src/sim/combat/charge';
import { perkTray } from '../../src/sim/gear/loot';
import { choosePerk, createFury } from '../../src/sim/sim';
import { FuryLoads, prepareTrip } from '../../src/loads';
import { realmArt } from '../../src/sim/content/realms';
import { checkpointOf } from '../../src/sim/fresh';
import { prepareFury } from '../../src/view/context';
import { openingRoom, soundHall } from './sound-room';

const FARM = { seed: 11, tutorial: true };
const LASER = [
  'dish-dial',
  'peck-it',
  'forecast',
  'world-cracks',
  'shellshock',
] as const;

void test('a muted level has both loops and every playable special before entry and reuses them through unmute and Again', async (t) => {
  const { audio, context, engine, held, requests, budget } = await soundHall(t);
  audio.setMix({ music: false, effects: false });
  const leave = audio.menu.open(new FakeLifecycle());
  await audio.titleReady;
  leave();
  const state = createFury(FARM);
  const ids = levelSounds(state);
  const decode = t.mock.method(context, 'decodeAudioData');
  await audio.prepareLevel(ids);
  assert.deepEqual(held(...ids), ids);
  const moves = Object.values(SPECIAL_RECORDING).filter(
    (id) => id !== SPECIAL_RECORDING.orbital,
  );
  assert.deepEqual(held(...LASER), []);
  assert.equal(
    LASER.some((id) => requests.includes('/audio/' + id + '.mp3')),
    false,
  );
  assert.deepEqual(held(...moves), moves);
  assert.deepEqual(
    held('farm', 'boss-act1', 'hay-bubble', 'lose', 'barn-burner', 'candy'),
    ['farm', 'boss-act1', 'hay-bubble', 'lose'],
  );
  assert.equal(requests.length, ids.length);
  assert.equal(decode.mock.callCount(), ids.length - 1);
  assert.equal(audio.files.cpuBytesOf('audio'), ids.length * 192);
  assert.equal(budget.used('encodedAudio'), ids.length * 192);
  audio.music.cue('farm', 1, 0);
  audio.setMix({ music: true, effects: true });
  audio.menu.press();
  audio.music.cue('boss-act1', 1, 0);
  assert.equal(context.started.length, 3);
  assert.equal(context.started[0]?.buffer, engine.sounds.buffer('farm'));
  assert.equal(context.started[1]?.buffer, engine.sounds.buffer('hay-bubble'));
  assert.equal(context.started[2]?.buffer, engine.sounds.buffer('boss-act1'));
  await audio.prepareLevel(levelSounds(createFury(FARM)));
  assert.equal(requests.length, ids.length);
  assert.equal(decode.mock.callCount(), ids.length - 1);
  assert.equal(budget.used('encodedAudio'), ids.length * 192);
  await engine.dispose();
  assert.equal(budget.used('encodedAudio'), 0);
});

void test('the level 19 shop reserves all five laser recordings and level 20 admits them behind a carried move through Again', async (t) => {
  const { audio, held, requests } = await openingRoom(t, 128);
  const resume = createFury(FARM).checkpoint;
  resume.stop = 18;
  resume.tally.hits = 2;
  const options = { seed: FARM.seed, resume };
  const state = createFury(options);
  const { art } = await prepareFury(audio, options);
  const loads = new FuryLoads(art, audio);
  try {
    assert.deepEqual(held(...LASER), []);
    state.phase = 'pick';
    state.offer = perkTray(state, 0);
    loads.anticipate(state);
    await loads.idle();
    assert.deepEqual(held(...LASER), []);
    for (const id of LASER)
      assert.equal(audio.files.encoded(`/audio/${id}.mp3`)?.length, 192);
    choosePerk(state, 0);
    const next = createFury({
      seed: FARM.seed,
      resume: checkpointOf(state, 'next'),
    });
    assert.notEqual(nextSpecial(next), 'orbital');
    assert.equal(nextSpecial(next, 1), 'orbital');
    await prepareTrip(art, audio, state);
    assert.deepEqual(held(...LASER), LASER);
    const count = requests.length;
    await audio.prepareLevel(levelSounds(next));
    assert.equal(requests.length, count);
    for (const id of LASER)
      assert.equal(
        requests.filter((path) => path === '/audio/' + id + '.mp3').length,
        1,
      );
  } finally {
    loads.dispose();
    art.dispose();
  }
});

void test('a title download in progress transfers to both simultaneous starts without a second request or decoder', async (t) => {
  const { audio, requests, context, held } = await soundHall(t);
  const owner = {};
  const signal = new AbortController().signal;
  const path = '/audio/farm.mp3';
  const file = audio.files.loadFile(path, 'audio', { owner, signal });
  const state = createFury(FARM);
  const decode = t.mock.method(context, 'decodeAudioData');
  const first = audio.prepareLevel(levelSounds(state));
  audio.files.release(owner);
  await Promise.all([first, audio.prepareLevel(levelSounds(state))]);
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
  await audio.prepareLevel(levelSounds(first));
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
  await audio.prepareLevel(levelSounds(moon));
  assert.equal(playing?.stopAt, fading);
  assert.equal(playing?.buffer, loop);
  assert.deepEqual(held('farm', 'boss-act1', 'moon', 'boss-act2', 'cat-slap'), [
    'moon',
    'boss-act2',
  ]);
  const count = requests.length;
  assert.equal(new Set(requests).size, count);
  await audio.prepareLevel(levelSounds(first));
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
  const refused = assert.rejects(
    audio.prepareLevel(levelSounds(state)),
    /boss-act1.mp3/,
  );
  await setImmediate();
  for (const delay of LOAD_POLICY.backoffMs) {
    t.mock.timers.tick(delay);
    await setImmediate();
  }
  await refused;
  assert.equal(attempts, LOAD_POLICY.retries + 1);
  assert.deepEqual(held('farm', 'boss-act1'), ['farm']);
  const count = requests.length;
  await audio.prepareLevel(levelSounds(state));
  assert.deepEqual(requests.slice(count), [path]);
  assert.deepEqual(held('farm', 'boss-act1'), ['farm', 'boss-act1']);
  assert.equal(audio.failures.size, 0);
});

void test('a corrupt laser recording blocks muted level 20 and Retry replaces only that file', async (t) => {
  const { audio, requests, held, corruptOnce } = await soundHall(t);
  const state = createFury({
    seed: FARM.seed,
    resume: { ...createFury(FARM).checkpoint, stop: 19 },
  });
  const path = '/audio/shellshock.mp3';
  audio.setMix({ music: false, effects: false });
  corruptOnce.add(path);
  await assert.rejects(audio.prepareLevel(levelSounds(state)), /shellshock/);
  assert.equal(requests.filter((url) => url === path).length, 1);
  assert.equal(audio.files.encoded(path), null);
  assert.deepEqual(held('kick', 'shellshock'), ['kick']);
  const count = requests.length;
  await audio.prepareLevel(levelSounds(state));
  assert.deepEqual(requests.slice(count), [path]);
  assert.deepEqual(held('kick', 'shellshock'), ['kick', 'shellshock']);
});

void test('a browser without a Web Audio device admits the level silently without requesting recordings', async (t) => {
  const budget = createBudget(DEVICE_BUDGETS.mobile);
  const engine = new AudioEngine({
    createContext() {
      throw new Error('No audio device');
    },
    budget,
    voices: { music: 2, sfx: 16, ui: 2 },
  });
  const audio = soundOnFrames(engine, new FakeFrames(), budget);
  const fetch = t.mock.method(
    globalThis,
    'fetch',
    async () => new Response(null, { status: 503 }),
  );
  await audio.prepareLevel(levelSounds(createFury(FARM)));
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

for (const quit of ['on launch', 'after loading']) {
  void test(`Play refunds a slow theme's slot before loading Farm and Quit ${quit} gets one fresh song`, async (t) => {
    const { audio, context, engine } = await soundHall(t);
    const life = new FakeLifecycle();
    const songs: AbortSignal[] = [];
    const title = '/audio/barn-burner.mp3';
    t.mock.method(
      globalThis,
      'fetch',
      async (url: string, { signal }: RequestInit) => {
        if (url !== title) return new Response(new Uint8Array(192));
        assert.ok(signal instanceof AbortSignal);
        songs.push(signal);
        if (songs.length === 1)
          await new Promise((resolve) =>
            signal.addEventListener('abort', resolve, { once: true }),
          );
        return new Response(new Uint8Array(42 * context.sampleRate));
      },
    );
    const leave = audio.menu.open(life);
    await setImmediate();
    assert.equal(songs[0]?.aborted, false);
    const ready = audio.prepareLevel(levelSounds(createFury(FARM)));
    leave();
    assert.equal(songs[0]?.aborted, true);
    if (quit === 'after loading') {
      await ready;
      assert.equal(engine.sounds.buffer('barn-burner'), null);
      assert.equal(engine.sounds.buffer('farm')?.length, 192);
      assert.equal(audio.failures.size, 0);
      audio.pin([]);
    }
    const close = audio.menu.open(life);
    await Promise.all([ready, audio.titleReady]);
    await context.settle();
    assert.equal(audio.failures.size, 0);
    assert.equal(songs.length, 2);
    assert.deepEqual(
      context.live().map((source) => source.loopEnd),
      [42],
    );
    close();
  });
}
