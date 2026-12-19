import { setImmediate } from 'node:timers/promises';
import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { AudioEngine } from '../../../../packages/audio/src/index';
import {
  createBudget,
  DEVICE_BUDGETS,
  type DeviceClass,
} from '../../../../packages/core/src/index';
import {
  FakeAudioContext,
  FakeFrames,
  FakeHaptics,
  FakeLifecycle,
} from '../../../../packages/testkit/src/index';
import { FuryAudio } from '../../src/audio/audio';
import type { AudioId } from '../../src/audio/ids';
import { createFury } from '../../src/sim/sim';
import { FuryLoads } from '../../src/loads';
import { prepareFury } from '../../src/view/context';
import { Loadout } from '../../src/view/gear/loadout';
import { standsLayout } from './stand-fixture';
import { theatre } from '../support/theatre';
import { letteringCanvas } from '../support/lettering';

async function hall(
  t: TestContext,
  corruptFirst = false,
  deviceClass: DeviceClass = 'mobile',
) {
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
  const audio = new FuryAudio(engine, {
    frames,
    haptics: new FakeHaptics(),
    deviceClass,
  });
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

const RUSH: AudioId[] = ['kick', 'coin', 'warning', 'ring', 'wind', 'lose'];

for (const device of ['mobile', 'desktop'] as const) {
  void test(`two simultaneous sound loads on ${device} share a bounded decoder queue and reuse the same effects`, async (t) => {
    const { audio, context, requests, held } = await hall(t, false, device);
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
  const { audio, context, held } = await hall(t);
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
  const { audio, context, held, engine } = await hall(t);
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

function openingRoom(t: TestContext) {
  theatre(t);
  letteringCanvas(t);
  Object.defineProperty(document, 'fonts', {
    configurable: true,
    value: { load: async () => [] },
  });
  return hall(t);
}

void test('a muted opening keeps the field and kicks, reserves the boss until wave one and reloads neither on Again', async (t) => {
  const { audio, requests, held } = await openingRoom(t);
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
    assert.deepEqual(held(...cast), ['farm', 'kick']);
    assert.equal(requests.includes('/audio/boss-act1.mp3'), false);
    const loads = new FuryLoads(art, audio);
    loads.enter(s);
    loads.fight(s);
    loads.nextTrip(s);
    await loads.idle();
    assert.ok(requests.includes('/audio/boss-act1.mp3'));
    assert.deepEqual(held(...cast), ['farm', 'kick', 'lose']);
    loads.anticipate(s, { type: 'phase', phase: 'wave' });
    await loads.idle();
    assert.deepEqual(held(...cast), ['farm', 'kick', 'boss-act1', 'lose']);
    assert.equal(loads.lastFailedLoad, null);
    loads.dispose();
    const count = requests.length;
    const again = new FuryLoads(art, audio);
    again.enter(s);
    again.fight(s);
    again.nextTrip(s);
    again.anticipate(s, { type: 'phase', phase: 'wave' });
    await again.idle();
    assert.equal(requests.length, count);
    assert.equal(again.lastFailedLoad, null);
    again.anticipate(s, {
      type: 'music',
      track: 'boss-act1',
      rate: 1,
      zero: 0,
    });
    await again.idle();
    assert.equal(requests.at(-1), '/audio/candy.mp3');
    assert.deepEqual(held(...cast), ['farm', 'kick', 'boss-act1', 'lose']);
    again.anticipate(s, { type: 'phase', phase: 'travel' });
    await again.idle();
    assert.deepEqual(held(...cast), ['kick', 'boss-act1', 'candy', 'lose']);
    again.dispose();
  } finally {
    art.dispose();
  }
});

void test('a late background failure after quitting cannot replace a fresh level diagnostic', async (t) => {
  const art = theatre(t);
  const { audio } = await hall(t);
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

void test('an equipped feather arriving after control uses its fitted plate then replaces that one icon without refetching', async (t) => {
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
    if (url === path) await wait;
    return request(url);
  });
  const resumeRun = createFury({
    seed: 11,
    perks: ['piano', 'honey', 'coil', 'feather'],
  }).checkpoint;
  const options = { seed: 11, resume: resumeRun };
  const level = prepareFury(audio, options);
  const result = await Promise.race([level, setImmediate()]);
  if (!result) {
    resume();
    (await level).art.dispose();
    assert.fail('An optional icon held up launch');
  }
  const { art } = result;
  const loadout = new Loadout(art);
  try {
    const s = createFury(options);
    const layout = standsLayout(1280, 720);
    loadout.update(s, layout, 0);
    const icon = loadout.view.children[1];
    assert.ok(icon && 'texture' in icon);
    assert.equal(art.ready(path), false);
    assert.ok(art.cutout('bridle', 3).width > 1);
    assert.equal(icon.texture, art.cutout('bridle', 3));
    for (const id of ['piano', 'honey', 'coil'])
      assert.equal(art.ready('/arcade/gear/' + id + '.webp'), true);
    const loaded = art.load(path);
    resume();
    await loaded;
    loadout.update(s, layout, 0);
    assert.equal(icon.texture, art.get(path));
    assert.equal(requests.filter((url) => url === path).length, 1);
  } finally {
    resume();
    loadout.view.destroy({ children: true });
    art.dispose();
  }
});
