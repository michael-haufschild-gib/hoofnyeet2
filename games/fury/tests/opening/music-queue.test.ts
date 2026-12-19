import { LOAD_POLICY } from '../../../../packages/assets/src/index';
import { setImmediate } from 'node:timers/promises';
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  type FakeAudioContext,
  FakeLifecycle,
} from '../../../../packages/testkit/src/index';
import { soundHall, openingRoom } from './sound-room';
import type { AudioId } from '../../src/audio/ids';
import { createFury } from '../../src/sim/sim';
import { FuryLoads, prepareTrip } from '../../src/loads';
import { prepareFury } from '../../src/view/context';
import { Loadout } from '../../src/view/gear/loadout';
import { standsLayout } from '../controls/stand-fixture';
import { theatre } from '../support/theatre';

void test('the next field downloads during the fight but waits for travel to replace the previous loop', async (t) => {
  const { audio, held, requests } = await soundHall(t);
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
  const { audio, held, context, requests } = await soundHall(t);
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
  const { audio, held, requests, context } = await soundHall(t);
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
  const { audio, held, requests } = await soundHall(t, true);
  await audio.reserve('boss-act1');
  await audio.reserve('farm');
  await audio.load(['boss-act1']);
  assert.deepEqual([...audio.failures.keys()], ['boss-act1']);
  await audio.load(['boss-act1', 'farm']);
  assert.deepEqual(held('boss-act1', 'farm'), ['boss-act1', 'farm']);
  assert.equal(audio.failures.size, 0);
  assert.equal(requests.length, 3);
});

const RUSH: AudioId[] = ['kick', 'coin', 'warning', 'ring', 'wind', 'lose'];

for (const device of ['mobile', 'desktop'] as const) {
  void test(`two simultaneous sound loads on ${device} share a bounded decoder queue and reuse the same effects`, async (t) => {
    const { audio, context, requests, held } = await soundHall(
      t,
      false,
      device,
    );
    const decode = context.decodeAudioData.bind(context);
    let active = 0;
    let peak = 0;
    context.decodeAudioData = async (bytes) => {
      peak = Math.max(peak, ++active);
      await setImmediate();
      active--;
      return decode(bytes);
    };
    await Promise.all([
      audio.load(RUSH),
      audio.load(['farm', 'kick', 'warning']),
    ]);
    assert.equal(peak, device === 'mobile' ? 2 : 4);
    assert.equal(requests.length, RUSH.length + 1);
    assert.deepEqual(held(...RUSH, 'farm'), [...RUSH, 'farm']);
  });
}

function holdDecoder(context: FakeAudioContext) {
  const decode = context.decodeAudioData.bind(context);
  let resume: () => void = () => {
    throw new Error('The decoder queue is empty');
  };
  const wait = new Promise<void>((wake) => {
    resume = wake;
  });
  let calls = 0;
  context.decodeAudioData = async (bytes) => {
    calls++;
    await wait;
    return decode(bytes);
  };
  return { resume, calls: () => calls };
}

void test('leaving while music waits for a decoder retires the song without discarding pending effects', async (t) => {
  const { audio, context, held } = await soundHall(t);
  const backlog = holdDecoder(context);
  audio.pin(['farm']);
  const work = audio.load([...RUSH, 'farm']);
  await setImmediate();
  assert.equal(backlog.calls(), 2);
  audio.pin([]);
  backlog.resume();
  await work;
  assert.equal(backlog.calls(), RUSH.length);
  assert.deepEqual(held(...RUSH, 'farm'), RUSH);
});

void test('closing the device with a decoder backlog cancels every waiting decode and releases every effect', async (t) => {
  const { audio, context, held, engine } = await soundHall(t);
  const backlog = holdDecoder(context);
  const work = audio.load(RUSH);
  await setImmediate();
  await engine.dispose();
  backlog.resume();
  await work;
  assert.equal(backlog.calls(), 2);
  assert.deepEqual(held(...RUSH), []);
  assert.equal(audio.failures.size, 0);
});

void test('a muted opening holds both loops and the funeral before control and reserves the next field only at the perk screen', async (t) => {
  const { audio, requests, held } = await openingRoom(t, 128);
  audio.setMix({ music: false, effects: false });
  const leave = audio.menu.open(new FakeLifecycle());
  await setImmediate();
  leave();
  assert.deepEqual(requests, ['/audio/hay-bubble.mp3']);
  const options = { seed: 11, tutorial: true };
  const s = createFury(options);
  const { art } = await prepareFury(audio, options);
  try {
    assert.equal(requests[1], '/audio/farm.mp3');
    const cast: AudioId[] = ['farm', 'kick', 'boss-act1', 'candy', 'lose'];
    assert.deepEqual(held(...cast), ['farm', 'kick', 'boss-act1', 'lose']);
    const count = requests.length;
    const loads = new FuryLoads(art, audio);
    loads.enter();
    await loads.idle();
    assert.equal(requests.length, count);
    loads.anticipate(s);
    await loads.idle();
    assert.equal(loads.lastFailedLoad, null);
    assert.equal(requests.filter((p) => p === '/audio/candy.mp3').length, 1);
    assert.deepEqual(held(...cast), ['farm', 'kick', 'boss-act1', 'lose']);
    await prepareTrip(art, audio, s);
    assert.deepEqual(held(...cast), ['kick', 'boss-act1', 'candy', 'lose']);
    assert.equal(requests.filter((p) => p === '/audio/candy.mp3').length, 1);
    loads.dispose();
  } finally {
    art.dispose();
  }
});

void test('a late background failure after quitting cannot replace a fresh level diagnostic', async (t) => {
  const art = theatre(t);
  const { audio } = await soundHall(t);
  const loads = new FuryLoads(art, audio);
  const broken = new Error('damaged sheet');
  loads.track(Promise.reject(broken));
  await loads.idle();
  assert.equal(loads.lastFailedLoad, broken);
  loads.track(Promise.reject(new Error('earlier sheet')));
  loads.dispose();
  await setImmediate();
  assert.equal(loads.lastFailedLoad, broken);
});

void test('a held feather delays control and draws its final icon on the very first frame from one request', async (t) => {
  const { audio, requests } = await openingRoom(t);
  const path = '/arcade/gear/feather.webp';
  let resume: () => void = () => {
    throw new Error('No gear request');
  };
  const wait = new Promise<void>((release) => {
    resume = release;
  });
  const request = globalThis.fetch;
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    const reply = await request(url);
    if (url === path) await wait;
    return reply;
  });
  const resumeRun = createFury({
    seed: 11,
    perks: ['piano', 'honey', 'coil', 'feather'],
  }).checkpoint;
  const options = { seed: 11, resume: resumeRun };
  let opened = false;
  const level = prepareFury(audio, options).then((kit) => {
    opened = true;
    return kit;
  });
  try {
    await setImmediate();
    assert.equal(requests.includes(path), true);
    assert.equal(opened, false);
  } finally {
    resume();
  }
  const { art } = await level;
  const loadout = new Loadout(art);
  try {
    const s = createFury(options);
    loadout.update(s, standsLayout(1280, 720), 0);
    const icon = loadout.view.children[1];
    assert.ok(icon && 'texture' in icon);
    assert.ok(art.cutout('bridle', 3).width > 1);
    assert.equal(icon.texture, art.get(path));
    for (const id of resumeRun.perks)
      assert.equal(art.ready('/arcade/gear/' + id + '.webp'), true);
    assert.equal(requests.filter((url) => url === path).length, 1);
  } finally {
    loadout.view.destroy({ children: true });
    art.dispose();
  }
});

void test('the opening registers each sheet once before control and releases closed bitmaps even when the sky has already been staged', async (t) => {
  const { audio, requests } = await openingRoom(t, 128);
  const options = { seed: 11, tutorial: true };
  const names = new Set<string>();
  const { art } = await prepareFury(audio, options, (texture, url, files) => {
    assert.equal(names.has(url), false);
    names.add(url);
    const bitmap = files.bitmap(url);
    assert.equal(texture.source.resource, bitmap);
    bitmap?.close();
  });
  try {
    const sky = '/arcade/borrowed-farm-sky.webp';
    assert.equal(art.get(sky).width, 128);
    assert.equal(audio.files.bitmap(sky), null);
    assert.equal(names.has(sky), true);
    assert.equal(
      names.size,
      requests.filter(
        (path) =>
          path.endsWith('.webp') && !path.startsWith('/arcade/curtain-'),
      ).length,
    );
    assert.equal(await art.load(sky), art.get(sky));
    assert.equal(requests.filter((path) => path === sky).length, 1);
  } finally {
    art.dispose();
  }
  assert.equal(audio.files.encoded('/arcade/borrowed-farm-sky.webp'), null);
});

void test('a failed arena after earlier opening uploads releases all image claims and the same plan can retry', async (t) => {
  const { audio } = await openingRoom(t, 128);
  const sky = '/arcade/borrowed-farm-sky.webp';
  const request = globalThis.fetch;
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let block = true;
  t.mock.method(globalThis, 'fetch', async (url: string) =>
    block && url === sky ? new Response(null, { status: 404 }) : request(url),
  );
  let staged = 0;
  const play = () =>
    prepareFury(audio, { seed: 11, tutorial: true }, (_texture, url, files) => {
      staged++;
      files.bitmap(url)?.close();
    });
  const rejected = assert.rejects(play(), /Illustration unavailable/);
  await setImmediate();
  for (const delay of LOAD_POLICY.backoffMs) {
    t.mock.timers.tick(delay);
    await setImmediate();
  }
  await rejected;
  assert.ok(staged > 0);
  assert.equal(audio.files.cpuBytesOf('image'), 0);
  block = false;
  const { art } = await play();
  assert.equal(art.get(sky).width, 128);
  art.dispose();
  assert.equal(audio.files.cpuBytesOf('image'), 0);
});
