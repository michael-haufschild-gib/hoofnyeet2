import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { setImmediate } from 'node:timers/promises';
import { LOAD_POLICY } from '../../../../packages/assets/src/index';
import { createScope } from '../../../../packages/core/src/index';
import { FakeLifecycle } from '../../../../packages/testkit/src/index';
import type { AudioId } from '../../src/audio/ids';
import { BUTTON_POP } from '../../src/audio/ids';
import { levelSounds } from '../../src/audio/stream';
import { FuryPreview } from '../../src/preview';
import { FURY_SAVE } from '../../src/save/save';
import { blankFury } from '../../src/sim/fresh';
import { optionsFor, planRun } from '../../src/ui/selection';
import { prepareFury } from '../../src/view/context';
import { openingRoom, soundHall } from '../opening/sound-room';

const LATE = [
  'boing',
  'laugh',
  'tooth-plink',
  'dish-dial',
  'peck-it',
  'forecast',
] as const;

function hold(t: TestContext, ids: readonly AudioId[]) {
  const fetch = globalThis.fetch;
  const paths = new Set(ids.map((id) => '/audio/' + id + '.mp3'));
  const signals = new Map<string, AbortSignal>();
  let release = () => {};
  const promise = new Promise<void>((done) => {
    release = done;
  });
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    if (paths.has(url) && !signals.has(url)) {
      const { signal } = init;
      assert.ok(signal instanceof AbortSignal);
      signals.set(url, signal);
      await new Promise<void>((allow, reject) => {
        signal.addEventListener('abort', () => reject(signal.reason), {
          once: true,
        });
        void promise.then(allow);
      });
    }
    return fetch(url, init);
  });
  return { signals, release };
}

function options(level?: number) {
  const save = { ...FURY_SAVE.fresh(), tutorialDone: true };
  const plan = level
    ? planRun({ freeLevel: level, watch: true }, save, 11)
    : planRun('fresh', save, 11);
  return optionsFor(plan, save);
}

void test('a lost spectator script releases the transferred Farm preview before the next player starts', async (t) => {
  const { audio, requests } = await openingRoom(t, 128);
  const preview = new FuryPreview(audio, 'mobile');
  const show = options(1);
  const torso = '/art/sprites/torso.webp';
  preview.select(show, { music: true, effects: true });
  await setImmediate();
  const picture = audio.files.bitmap(torso);
  assert.equal(picture?.width, 128);
  let fail = () => {};
  const broadcast = new Promise<void>((_, reject) => {
    fail = () => reject(new Error('Signal lost'));
  });
  const launch = createScope('launch');
  audio.watchOpening(launch);
  const watch = prepareFury(audio, show, undefined, undefined, launch, {
    guide: () => assert.fail('The first level needs no book'),
    broadcast,
  });
  preview.clear();
  const rejected = assert.rejects(watch, /Signal lost/);
  try {
    await setImmediate();
    assert.equal(audio.files.bitmap(torso), picture);
    assert.equal(requests.filter((path) => path === torso).length, 1);
  } finally {
    fail();
    await rejected;
    launch.dispose();
  }
  assert.equal(audio.files.cpuBytesOf('image'), 0);
  const { art } = await prepareFury(audio, options());
  try {
    assert.equal(art.ready(torso), true);
    assert.equal(requests.filter((path) => path === torso).length, 2);
  } finally {
    art.dispose();
  }
});

for (const level of [121, 37]) {
  void test(`stopping a level ${level} Watch opening frees every download slot for an immediate fresh Farm`, async (t) => {
    const { audio, held, requests } = await openingRoom(t, 128);
    const show = options(level);
    const farm = options();
    const required = levelSounds(blankFury(farm));
    const bill = levelSounds(blankFury(show));
    assert.deepEqual(
      LATE.filter((id) => bill.includes(id) && !required.includes(id)),
      LATE,
    );
    const queued = 'beat-box';
    assert.ok(LATE.every((id) => bill.indexOf(id) < bill.indexOf(queued)));
    assert.ok(!required.includes(queued));
    const slow = hold(t, LATE);
    const launch = createScope('launch');
    audio.watchOpening(launch);
    const watch = prepareFury(audio, show, undefined, undefined, launch);
    const abandoned = assert.rejects(watch, { name: 'AbortError' });
    try {
      await setImmediate();
      assert.equal(slow.signals.size, LOAD_POLICY.parallel);
      audio.pin([]);
      launch.dispose();
      const stopped = [...slow.signals.values()].filter((s) => s.aborted);
      assert.equal(stopped.length, LOAD_POLICY.parallel);
      const { art } = await prepareFury(audio, farm);
      try {
        await abandoned;
        assert.deepEqual(held(...required), required);
        assert.deepEqual(held(...LATE), []);
        assert.equal(audio.failures.size, 0);
        assert.equal(requests.includes('/audio/beat-box.mp3'), false);
        assert.equal(art.ready('/art/sprites/torso.webp'), true);
      } finally {
        art.dispose();
      }
    } finally {
      launch.dispose();
      slow.release();
      await abandoned;
    }
  });
}

void test('a stopped Watch releases only its own claim on a menu click, a title preview, a reservation and a shared effect', async (t) => {
  const { audio, held, requests } = await soundHall(t);
  const slow = hold(t, [BUTTON_POP, 'boing', 'laugh', 'forecast', 'dish-dial']);
  const owner = new AbortController();
  const ticket = createScope('watch');
  audio.watchOpening(ticket);
  const watching = audio.prepareLevel([
    BUTTON_POP,
    'boing',
    'laugh',
    'forecast',
    'dish-dial',
  ]);
  const preview = audio.files.loadFile('/audio/boing.mp3', 'audio', {
    owner,
    signal: owner.signal,
  });
  const reserve = audio.reserve('forecast');
  const sharing = audio.load(['laugh']);
  try {
    await setImmediate();
    assert.equal(slow.signals.size, 5);
    ticket.dispose();
    assert.deepEqual(
      [...slow.signals]
        .filter(([, signal]) => signal.aborted)
        .map(([path]) => path),
      ['/audio/dish-dial.mp3'],
    );
  } finally {
    slow.release();
    ticket.dispose();
  }
  const leave = audio.menu.open(new FakeLifecycle());
  await Promise.all([audio.titleReady, sharing, reserve, watching]);
  leave();
  assert.equal((await preview).outcome, 'loaded');
  audio.files.release(owner);
  assert.equal(audio.files.encoded('/audio/forecast.mp3')?.length, 192);
  assert.deepEqual(
    held(BUTTON_POP, 'boing', 'laugh', 'forecast', 'dish-dial'),
    [BUTTON_POP, 'laugh'],
  );
  assert.equal(
    requests.filter((url) => url === '/audio/hay-bubble.mp3').length,
    1,
  );
  assert.equal(audio.failures.size, 0);
});

void test('an immediate replay after Stop replaces the aborted transfer without a stale failure or a second decode', async (t) => {
  const { audio, context, held, requests } = await soundHall(t);
  const decode = t.mock.method(context, 'decodeAudioData');
  const slow = hold(t, ['forecast']);
  const ticket = createScope('watch');
  audio.watchOpening(ticket);
  const watching = audio.prepareLevel(['forecast']);
  try {
    await setImmediate();
    ticket.dispose();
    const again = audio.prepareLevel(['forecast']);
    assert.equal(slow.signals.get('/audio/forecast.mp3')?.aborted, true);
    await Promise.all([watching, again]);
    assert.deepEqual(requests, ['/audio/forecast.mp3']);
    assert.deepEqual(held('forecast'), ['forecast']);
    assert.equal(decode.mock.callCount(), 1);
    assert.equal(audio.failures.size, 0);
  } finally {
    ticket.dispose();
    slow.release();
  }
});

for (const stopAgain of [false, true]) {
  const result = stopAgain
    ? 'a second Stop drops both recordings before the waiting cue decodes'
    : 'a human level adopts a live recording and a waiting cue';
  void test(`after a spectator stops while native audio decodes, ${result}`, async (t) => {
    const { audio, context, held, requests } = await soundHall(t);
    let release = () => {};
    const wait = new Promise<void>((done) => {
      release = done;
    });
    const decode = context.decodeAudioData.bind(context);
    const decoder = t.mock.method(
      context,
      'decodeAudioData',
      async (bytes: ArrayBuffer) => {
        await wait;
        return decode(bytes);
      },
    );
    const ticket = createScope('watch');
    const clips = ['peck-it', 'boing', 'forecast', 'laugh'] as const;
    audio.watchOpening(ticket);
    const watching = audio.prepareLevel(clips);
    await setImmediate();
    assert.equal(decoder.mock.callCount(), 2);
    ticket.dispose();
    const replay = createScope('replay');
    if (stopAgain) audio.watchOpening(replay);
    const claimed = audio.prepareLevel(['boing', 'laugh']);
    replay.dispose();
    release();
    await Promise.all([watching, claimed]);
    assert.deepEqual(held(...clips), stopAgain ? [] : ['boing', 'laugh']);
    assert.equal(decoder.mock.callCount(), stopAgain ? 2 : 3);
    assert.equal(audio.failures.size, 0);
    await audio.prepareLevel(clips);
    assert.equal(requests.length, 4);
    assert.deepEqual(held(...clips), clips);
  });
}
