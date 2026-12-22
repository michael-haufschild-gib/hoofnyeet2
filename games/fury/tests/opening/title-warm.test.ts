import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { setImmediate } from 'node:timers/promises';
import { LOAD_POLICY } from '../../../../packages/assets/src/index';
import {
  decodeSave,
  DEVICE_BUDGETS,
} from '../../../../packages/core/src/index';
import { FakeLifecycle } from '../../../../packages/testkit/src/index';
import { prepareFight } from '../../src/loads';
import { FuryPreview } from '../../src/preview';
import { FURY_SAVE } from '../../src/save/save';
import { createFury } from '../../src/sim/sim';
import { FuryArt } from '../../src/view/art';
import { PRACTICE_PICTURES } from '../../src/view/footwork/drill';
import {
  GUNNER_SHEET,
  STUNT_SHEETS,
  prepareStuntPictures,
} from '../../src/view/footwork/pictures';
import { prepareFury } from '../../src/view/context';
import { actorPath, costumePath } from '../../src/view/players/program';
import { openingRoom } from './sound-room';

const MIX = { music: true, effects: true };
const FARM = { seed: 11, tutorial: true };
const FIELD = '/audio/farm.mp3';
const KICK = '/audio/kick.mp3';
const SKY = '/arcade/borrowed-farm-sky.webp';
const TORSO = '/art/sprites/torso.webp';

function stalled(t: TestContext, paths?: readonly string[]) {
  const signals = new Map<string, AbortSignal>();
  let resume: () => void = () => {
    throw new Error('Missing request gate');
  };
  const wait = new Promise<void>((release) => {
    resume = release;
  });
  const request = globalThis.fetch;
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    if (!paths || paths.includes(url)) {
      if (init.signal) signals.set(url, init.signal);
      await wait;
    }
    return request(url, init);
  });
  return { signals, resume };
}

void test('a painted Farm title retains its theme and transfers every opening file to Play with one request and one decoder', async (t) => {
  const { audio, requests, context, held } = await openingRoom(t, 128);
  const leave = audio.menu.open(new FakeLifecycle());
  await audio.titleReady;
  assert.deepEqual(requests, [
    '/audio/hay-bubble.mp3',
    '/audio/barn-burner.mp3',
  ]);
  const preview = new FuryPreview(audio, 'mobile');
  const unpack = t.mock.method(context, 'decodeAudioData');
  preview.select(FARM, MIX);
  await setImmediate();
  assert.equal(unpack.mock.callCount(), 0);
  assert.deepEqual(held('barn-burner', 'hay-bubble', 'farm', 'kick'), [
    'barn-burner',
    'hay-bubble',
  ]);
  assert.equal(audio.files.encoded(FIELD)?.length, 192);
  assert.equal(audio.files.encoded(KICK)?.length, 192);
  assert.equal(audio.files.bitmap(SKY)?.width, 128);
  assert.equal(audio.files.encoded('/audio/boss-act1.mp3'), null);
  const cold = requests.slice();
  const run = prepareFury(audio, FARM);
  const release = t.mock.method(audio.files, 'release');
  preview.clear();
  assert.equal(release.mock.callCount(), 1);
  leave();
  const { art } = await run;
  try {
    assert.equal(art.ready(SKY), true);
    for (const path of [
      actorPath('tnt'),
      actorPath('piggy'),
      costumePath('hotseat'),
      costumePath('nightshift'),
      STUNT_SHEETS.LLRR,
    ])
      assert.equal(requests.includes(path), false, path);
    for (const id of ['ghost', 'skeleton', 'reaper'] as const)
      assert.equal(art.actor(id).width, 128, id);
    assert.deepEqual(held('barn-burner', 'farm', 'kick'), ['farm', 'kick']);
    assert.deepEqual(requests.slice(0, cold.length), cold);
    assert.equal(requests.includes('/audio/boss-act1.mp3'), true);
    assert.equal(
      unpack.mock.callCount(),
      requests.filter((path) => path.endsWith('.mp3')).length - 2,
    );
    assert.equal(new Set(requests).size, requests.length);
  } finally {
    art.dispose();
  }
});

void test('Play during two title transfers keeps them alive and immediately takes the other four slots', async (t) => {
  const { audio, requests } = await openingRoom(t, 128);
  const preview = new FuryPreview(audio, 'mobile');
  const { signals, resume } = stalled(t);
  preview.select(FARM, MIX);
  await setImmediate();
  assert.deepEqual([...signals.keys()], [FIELD, SKY]);
  const run = prepareFury(audio, FARM);
  preview.clear();
  await setImmediate();
  assert.equal(signals.size, 6);
  assert.deepEqual(
    [...signals.values()].map((signal) => signal.aborted),
    Array(6).fill(false),
  );
  resume();
  const { art } = await run;
  try {
    assert.equal(art.ready(SKY), true);
    assert.equal(new Set(requests).size, requests.length);
  } finally {
    art.dispose();
  }
});

void test('switching from Farm to Candy cancels only the old route and keeps a shared kick and torso until hide', async (t) => {
  const { audio, requests } = await openingRoom(t, 128);
  const preview = new FuryPreview(audio, 'mobile');
  const { signals, resume } = stalled(t, [KICK, SKY]);
  preview.select(FARM, MIX);
  await setImmediate();
  const torso = audio.files.bitmap(TORSO);
  assert.equal(torso?.width, 128);
  const checkpoint = { ...createFury(FARM).checkpoint, stop: 1 };
  preview.select({ seed: FARM.seed, resume: checkpoint }, MIX);
  await setImmediate();
  assert.equal(signals.get(SKY)?.aborted, true);
  assert.equal(signals.get(KICK)?.aborted, false);
  assert.equal(audio.files.encoded(FIELD), null);
  assert.equal(audio.files.encoded('/audio/candy.mp3')?.length, 192);
  assert.equal(audio.files.bitmap('/art/candy-crematorium.webp')?.width, 128);
  assert.equal(audio.files.bitmap(TORSO), torso);
  assert.equal(requests.filter((path) => path === TORSO).length, 1);
  preview.clear();
  assert.equal(signals.get(KICK)?.aborted, true);
  resume();
  await setImmediate();
  assert.equal(audio.files.cpuBytes, 0);
  assert.equal(torso?.width, 0);
});

void test('a muted mobile title keeps only the click and leaves room for its in-flight bitmaps under the image budget', async (t) => {
  const { audio, requests } = await openingRoom(t, 1024);
  const muted = { music: false, effects: false };
  audio.setMix(muted);
  const leave = audio.menu.open(new FakeLifecycle());
  await audio.titleReady;
  const preview = new FuryPreview(audio, 'mobile');
  preview.select(FARM, muted);
  await setImmediate();
  assert.deepEqual(
    requests.filter((path) => path.endsWith('.mp3')),
    ['/audio/hay-bubble.mp3'],
  );
  assert.ok(audio.files.cpuBytesOf('image') >= 16 * 1024 * 1024);
  assert.equal(audio.files.encoded('/arcade/acts/baler.webp')?.length, 192);
  assert.equal(audio.files.bitmap('/arcade/acts/baler.webp'), null);
  assert.ok(audio.files.cpuBytes < DEVICE_BUDGETS.mobile.imageCopies);
  preview.clear();
  leave();
  assert.equal(audio.files.cpuBytesOf('image'), 0);
  assert.equal(audio.files.encoded('/audio/hay-bubble.mp3')?.byteLength, 192);
  assert.equal(audio.files.cpuBytes, 192);
});

void test('a broken picture while browsing makes a fresh request on Play and leaves no failed claim behind', async (t) => {
  const { audio } = await openingRoom(t, 128);
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const request = globalThis.fetch;
  let misses = 0;
  t.mock.method(globalThis, 'fetch', (url: string) => {
    if (url === TORSO && ++misses <= 3)
      return Promise.resolve(new Response('', { status: 404 }));
    return request(url);
  });
  const preview = new FuryPreview(audio, 'mobile');
  preview.select(FARM, MIX);
  await setImmediate();
  for (const delay of LOAD_POLICY.backoffMs) {
    t.mock.timers.tick(delay);
    await setImmediate();
  }
  assert.equal(misses, 3);
  assert.equal(audio.files.bitmap(TORSO), null);
  const run = prepareFury(audio, FARM);
  preview.clear();
  const { art } = await run;
  try {
    assert.equal(misses, 4);
    assert.equal(art.ready(TORSO), true);
  } finally {
    art.dispose();
  }
});

for (const music of [false, true]) {
  const asset = music ? 'barn-burner' : 'hay-bubble';
  const path = '/audio/' + asset + '.mp3';
  void test(`the title and preview wait for ${asset} when music is ${music ? 'on' : 'off'}`, async (t) => {
    const { audio, held } = await openingRoom(t, 128);
    audio.setMix({ music, effects: false });
    const { signals, resume } = stalled(t, music ? [path] : undefined);
    const leave = audio.menu.open(new FakeLifecycle());
    const ready = [audio.titleReady, audio.previewReady];
    try {
      for (const gate of ready)
        assert.equal(
          await Promise.race([gate.then(() => true), setImmediate(false)]),
          false,
        );
      assert.deepEqual([...signals.keys()], [path]);
      if (music)
        assert.deepEqual(held('hay-bubble', 'barn-burner'), ['hay-bubble']);
      resume();
      await Promise.all(ready);
      const expected = music ? ['hay-bubble', 'barn-burner'] : ['hay-bubble'];
      assert.deepEqual(held('hay-bubble', 'barn-burner'), expected);
    } finally {
      resume();
      leave();
    }
  });
}

void test('an oversized pair of title images retires speculation and releases the bitmaps', async (t) => {
  const { audio, requests } = await openingRoom(t, 2048);
  const preview = new FuryPreview(audio, 'mobile');
  preview.select(FARM, { music: false, effects: false });
  await setImmediate();
  assert.equal(audio.files.cpuBytes, 0);
  assert.ok(requests.length <= 3);
});

void test('switching title routes and muting during a shared request still gives Play and Again one copy', async (t) => {
  const { audio, requests } = await openingRoom(t, 128);
  const preview = new FuryPreview(audio, 'mobile');
  const { signals, resume } = stalled(t, [TORSO]);
  const candy = {
    seed: FARM.seed,
    resume: { ...createFury(FARM).checkpoint, stop: 1 },
  };
  preview.select(candy, MIX);
  await setImmediate();
  const torso = signals.get(TORSO);
  assert.equal(torso?.aborted, false);
  preview.select(FARM, MIX);
  preview.select(FARM, { music: true, effects: false });
  preview.select(FARM, MIX);
  const play = prepareFury(audio, FARM);
  preview.clear();
  preview.clear();
  assert.equal(torso?.aborted, false);
  resume();
  const { art } = await play;
  const state = createFury(FARM);
  try {
    const settled = requests.slice();
    await prepareFight(art, audio, state);
    await prepareFight(art, audio, state);
    assert.deepEqual(requests, settled);
    assert.equal(requests.filter((path) => path === TORSO).length, 1);
    assert.equal(art.ready(TORSO), true);
  } finally {
    art.dispose();
  }
  assert.equal(audio.files.cpuBytesOf('image'), 0);
});

void test('a carried version four laser before level 20 shares its preview sheet with Play', async (t) => {
  const { audio, requests, held } = await openingRoom(t, 576);
  const laser = '/arcade/cast/skyhook.webp';
  const tally = { hits: 492, lastSpecial: { uses: 98, atHit: 490 } };
  const data = { run: { seed: 11, stop: 4, tally } };
  const raw = JSON.stringify({ version: 4, data });
  const resume = decodeSave(FURY_SAVE, () => raw).value.run;
  assert.equal(resume?.tally.orbitalAt, 98);
  const options = { seed: data.run.seed, resume };
  const preview = new FuryPreview(audio, 'mobile');
  preview.select(options, MIX);
  await setImmediate();
  assert.equal(requests.includes(laser), true);
  const start = prepareFury(audio, options);
  preview.clear();
  const { art } = await start;
  try {
    assert.equal(art.stunt('orbital').width, 144);
    const clips = [
      'dish-dial',
      'peck-it',
      'forecast',
      'world-cracks',
      'shellshock',
    ] as const;
    assert.deepEqual(held(...clips), clips);
    assert.equal(requests.filter((path) => path === laser).length, 1);
  } finally {
    art.dispose();
  }
});

void test('after full title Practice a fresh Farm rebuilds the shared pictures once and leaves locked families behind', async (t) => {
  const { audio, requests } = await openingRoom(t, 128);
  const preview = new FuryPreview(audio, 'mobile');
  preview.select(FARM, MIX);
  await setImmediate();
  assert.deepEqual(
    requests.filter((p) => p.includes('/stunt-') || p.endsWith('/gunner.webp')),
    [],
  );
  assert.equal(audio.files.bitmap(TORSO)?.width, 128);
  const rehearsal = new FuryArt(audio.files, (_, url, files) =>
    files.bitmap(url)?.close(),
  );
  await prepareStuntPictures(PRACTICE_PICTURES, (p) => rehearsal.load(p));
  rehearsal.dispose();
  assert.equal(audio.files.encoded(TORSO)?.length, 192);
  assert.equal(audio.files.bitmap(TORSO), null);
  const run = prepareFury(audio, FARM);
  preview.clear();
  const { art } = await run;
  try {
    assert.equal(art.get(TORSO).width, 128);
    assert.deepEqual(
      PRACTICE_PICTURES.filter((p) => !art.ready(p)),
      [
        ...Object.values(STUNT_SHEETS),
        GUNNER_SHEET,
        '/arcade/cast/rotisserie.webp',
      ],
    );
    assert.equal(requests.filter((p) => p === TORSO).length, 1);
  } finally {
    art.dispose();
  }
});
