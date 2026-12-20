import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { setImmediate } from 'node:timers/promises';
import {
  createBudget,
  createScope,
  DEVICE_BUDGETS,
} from '../../../../packages/core/src/index';
import { assembleHost } from '../../../../packages/host/src/index';
import {
  FakePlatform,
  FakeRenderHost,
} from '../../../../packages/testkit/src/index';
import { FURY_CATALOG, prepareFury, startFury } from '../../src/game';
import { createFury } from '../../src/sim/sim';
import { GADGETS, PERK_IDS, type PerkId } from '../../src/sim/types/perk-ids';
import { offerVerdict } from '../../src/view/gear/loot';
import { FALLOUT_SHEET, SHOE_SHEET } from '../../src/view/pictures';
import { openingRoom } from './sound-room';

for (const quit of ['immediately', 'after GPU failure']) {
  void test(`leaving a prepared run ${quit} frees its stage and music exactly once before a presenter exists`, async (t) => {
    const { audio, engine, held } = await openingRoom(t, 128);
    const budget = createBudget(DEVICE_BUDGETS.mobile);
    const render = new FakeRenderHost({ budget });
    const platform = new FakePlatform({ deviceClass: 'mobile' });
    const host = assembleHost({
      platform,
      render,
      audio: engine,
      loader: audio.files,
      catalog: FURY_CATALOG,
      budget,
      wallMs: () => 0,
    });
    t.after(() => host.dispose());
    const options = { seed: 11, tutorial: true };
    const prepare = () =>
      prepareFury(audio, options, (_texture, url, files) => {
        files.bitmap(url)?.close();
      });
    const kit = await prepare();
    const dispose = t.mock.method(kit.art, 'dispose');
    const release = t.mock.method(audio, 'pin');
    if (quit === 'after GPU failure') render.lose();
    const run = startFury(host, options, kit, null, 'performance');
    if (quit === 'after GPU failure') {
      await setImmediate();
      assert.equal(run.status.get().kind, 'failed');
    }
    assert.equal(kit.session, null);
    assert.deepEqual(held('farm', 'boss-act1'), ['farm', 'boss-act1']);
    run.dispose();
    run.dispose();
    render.restore();
    await setImmediate();
    assert.equal(dispose.mock.callCount(), 1);
    assert.deepEqual(
      release.mock.calls.map((call) => call.arguments),
      [[[]]],
    );
    assert.deepEqual(held('farm', 'boss-act1'), []);
    assert.equal(audio.files.cpuBytesOf('image'), 0);
    const next = await prepare();
    assert.equal(next.art.ready('/art/sprites/torso.webp'), true);
    startFury(host, options, next, null, 'performance').dispose();
    assert.equal(dispose.mock.callCount(), 1);
    assert.equal(audio.files.cpuBytesOf('image'), 0);
  });
}

void test('closing the page during launch cancels an unfinished icon and releases completed images before that response arrives', async (t) => {
  const { audio } = await openingRoom(t, 128);
  const page = createScope('page');
  const fetch = globalThis.fetch;
  const held: AbortSignal[] = [];
  let release = () => {};
  const waiting = new Promise<void>((go) => {
    release = go;
  });
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    if (url === '/arcade/gear/honey.webp' && init.signal) {
      held.push(init.signal);
      await waiting;
    }
    return fetch(url, init);
  });
  const kit = prepareFury(audio, { seed: 11 }, undefined, undefined, page);
  await setImmediate();
  const cached = audio.files.cpuBytesOf('image');
  page.dispose();
  const remaining = audio.files.cpuBytesOf('image');
  const cancelled = held.map((signal) => signal.aborted);
  release();
  const outcome = await kit.then(
    ({ art }) => {
      art.dispose();
      return 'ready';
    },
    (error: unknown) => (error instanceof Error ? error.name : 'other'),
  );
  assert.ok(cached > 65536);
  assert.deepEqual(cancelled, [true]);
  assert.deepEqual([remaining, outcome], [0, 'AbortError']);
});

async function reservedPictures(t: TestContext, perks: PerkId[]) {
  const { audio } = await openingRoom(t, 128);
  const held = new Set<string>();
  const o = { seed: 11 };
  const resume = {
    ...createFury(o).checkpoint,
    stop: 89,
    perks,
  };
  const { art } = await prepareFury(
    audio,
    { ...o, resume },
    (picture, _url, _files, mode) => {
      if (mode === 'standby') held.add(picture.source.label);
    },
  );
  return { art, held };
}

void test('a full loadout reserves only verdict props and passive icons outside every possible HUD slot', async (t) => {
  const { art, held } = await reservedPictures(t, [...PERK_IDS]);
  try {
    for (const path of held) assert.equal(art.ready(path), true, path);
    const live = new Set([
      ...GADGETS,
      'flush',
      'ghostly',
      'lifering',
      'spikes',
      'valve',
      'salvage',
      'vows',
      'carbon',
      'auditor',
      'wig',
      ...PERK_IDS.slice(-9),
    ]);
    for (const id of PERK_IDS)
      assert.equal(held.has('/arcade/gear/' + id + '.webp'), !live.has(id), id);
    assert.equal(held.size, 40 + PERK_IDS.length - live.size);
    for (const path of [
      '/arcade/cards/butter.webp',
      '/arcade/gear/tram.webp',
      '/art/sprites/wing-right.webp',
      SHOE_SHEET,
      '/arcade/understudies.webp',
      '/arcade/arcade-icons.webp',
      '/arcade/kit-rally.webp',
      '/arcade/cast/tribunal.webp',
      '/arcade/cast/objection.webp',
    ])
      assert.equal(held.has(path), true, path);
    for (const path of ['/arcade/kit-surgery.webp', FALLOUT_SHEET])
      assert.equal(held.has(path), false, path);
  } finally {
    art.dispose();
  }
});

void test('a fresh Farm run offers every fetched picture for upload immediately', async (t) => {
  const { audio } = await openingRoom(t, 128);
  const standby: string[] = [];
  const { art } = await prepareFury(
    audio,
    { seed: 11 },
    (picture, _url, _files, mode) => {
      if (mode === 'standby') standby.push(picture.source.label);
    },
  );
  try {
    assert.ok(art.ready('/arcade/cards/butter.webp'));
    assert.deepEqual(standby, []);
  } finally {
    art.dispose();
  }
});

void test('a passive icon stays ready for the first HUD row even behind duplicate machines on an old checkpoint', async (t) => {
  const { art, held } = await reservedPictures(t, [
    'long',
    ...GADGETS,
    ...GADGETS,
  ]);
  try {
    assert.equal(held.has('/arcade/gear/long.webp'), false);
    assert.equal(held.has('/arcade/gear/lucky.webp'), true);
    assert.equal(held.has('/arcade/gear/carbon.webp'), false);
  } finally {
    art.dispose();
  }
});

void test('the verdict offers one cached sheet per spare frame, never repeats a held frame and skips missed slots', async (t) => {
  const { audio, requests } = await openingRoom(t, 128);
  const { art } = await prepareFury(audio, { seed: 11 });
  try {
    const count = requests.length;
    const offers: string[] = [];
    const uploads = {
      stageBackdrop(texture: ReturnType<typeof art.get> | null, kind?: string) {
        if (texture) offers.push(kind + texture.source.label);
      },
    };
    for (const steps of [1, 2, 4]) {
      offers.length = 0;
      for (let tick = 0; tick <= 150; tick += steps) {
        offerVerdict(art, uploads, tick, steps, 120);
        offerVerdict(art, uploads, tick, 0, 120);
      }
      assert.deepEqual(offers, [
        'prop' + SHOE_SHEET,
        'prop/arcade/understudies.webp',
        'handoff/arcade/arcade-icons.webp',
        'prop/arcade/kit-rally.webp',
        'prop/arcade/cast/tribunal.webp',
        'prop/arcade/cast/objection.webp',
      ]);
    }
    offers.length = 0;
    offerVerdict(art, uploads, 74, 74, 120);
    assert.deepEqual(offers, ['handoff/arcade/cast/tribunal.webp']);
    assert.equal(requests.length, count);
  } finally {
    art.dispose();
  }
});
