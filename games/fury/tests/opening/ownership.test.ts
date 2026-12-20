import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { setImmediate } from 'node:timers/promises';
import { LOAD_POLICY } from '../../../../packages/assets/src/index';
import {
  createBudget,
  createScope,
  DEVICE_BUDGETS,
  encodeSave,
} from '../../../../packages/core/src/index';
import { assembleHost } from '../../../../packages/host/src/index';
import {
  FakePlatform,
  FakeRenderHost,
} from '../../../../packages/testkit/src/index';
import { FURY_CATALOG, prepareFury, startFury } from '../../src/game';
import { prepareFight } from '../../src/loads';
import { defaultFurySave, FURY_SAVE } from '../../src/save/save';
import { venueAt } from '../../src/sim/content/venues';
import { createFury } from '../../src/sim/sim';
import { GADGETS, PERK_IDS, type PerkId } from '../../src/sim/types/perk-ids';
import { optionsFor, planRun } from '../../src/ui/selection';
import { offerVerdict, verdictPictures } from '../../src/view/gear/loot';
import { FALLOUT_SHEET, SHOE_SHEET } from '../../src/view/pictures';
import { venuePainting } from '../../src/view/players/program';
import { openingRoom } from './sound-room';

for (const quit of ['immediately', 'after GPU failure']) {
  void test(`leaving a prepared run ${quit} frees its stage and music exactly once before a presenter exists`, async (t) => {
    const { audio, engine, held } = await openingRoom(t, 128);
    const budget = createBudget(DEVICE_BUDGETS.mobile);
    const render = new FakeRenderHost({ budget });
    const saved = defaultFurySave();
    saved.daily = { day: '2026-12-20', score: 73000 };
    saved.run = createFury({ seed: 77 }).checkpoint;
    const text = encodeSave(FURY_SAVE, saved);
    const platform = new FakePlatform({ deviceClass: 'mobile' });
    platform.kv.stored.set(FURY_SAVE.key, text);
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
    const options = optionsFor(planRun('fresh', saved, 11), saved);
    const prepare = (launch: typeof options) =>
      prepareFury(audio, launch, (_texture, url, files) => {
        files.bitmap(url)?.close();
      });
    const kit = await prepare(options);
    const dispose = t.mock.method(kit.art, 'dispose');
    const release = t.mock.method(audio, 'pin');
    if (quit === 'after GPU failure') render.lose();
    const run = startFury(host, options, kit, false, 'performance');
    assert.deepEqual(run.save.get(), saved);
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
    const pins = release.mock.calls.map((call) => call.arguments);
    assert.deepEqual(pins, [[[]]]);
    assert.deepEqual(held('farm', 'boss-act1'), []);
    assert.equal(audio.files.cpuBytesOf('image'), 0);
    const plan = planRun({ freeLevel: 1 }, saved, 11);
    const free = optionsFor(plan, saved);
    const next = await prepare(free);
    assert.equal(next.art.ready('/art/sprites/torso.webp'), true);
    const reads = t.mock.method(platform.kv, 'get');
    const session = startFury(host, free, next, plan.free, 'performance');
    assert.deepEqual(session.save.get(), defaultFurySave());
    session.dispose();
    assert.equal(reads.mock.callCount(), 0);
    assert.equal(platform.kv.stored.get(FURY_SAVE.key), text);
    assert.equal(dispose.mock.callCount(), 1);
    assert.equal(audio.files.cpuBytesOf('image'), 0);
  });
}

function holdFetch(t: TestContext, file: string) {
  const fetch = globalThis.fetch;
  const held: AbortSignal[] = [];
  let release = () => {};
  const waiting = new Promise<void>((go) => {
    release = go;
  });
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    if (url === file) {
      if (init?.signal) held.push(init.signal);
      await waiting;
    }
    return fetch(url, init);
  });
  return { held, release };
}

void test('closing the page during launch cancels an unfinished icon and releases completed images before that response arrives', async (t) => {
  const { audio } = await openingRoom(t, 128);
  const page = createScope('page');
  const { held, release } = holdFetch(t, '/arcade/gear/honey.webp');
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
      if (mode === 'prop') held.add(picture.source.label);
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
      if (mode) standby.push(picture.source.label);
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

void test('a full loadout keeps verdict props compressed until the last sky has registered', async (t) => {
  const { audio, requests } = await openingRoom(t, 128);
  const resume = {
    ...createFury({ seed: 11 }).checkpoint,
    stop: 89,
    perks: [...PERK_IDS],
  };
  const plan = { seed: 11, resume };
  const state = createFury(plan);
  const sky = venuePainting(venueAt(state.route, state.stop));
  const expected = verdictPictures(state.perks);
  const { release } = holdFetch(t, sky);
  let ready = 0;
  const staged: string[] = [];
  const props: string[] = [];
  const play = prepareFury(
    audio,
    plan,
    (picture, url, files, mode) => {
      staged.push(picture.source.label);
      if (mode === 'prop') props.push(picture.source.label);
      files.bitmap(url)?.close();
    },
    () => ready++,
  );
  await setImmediate();
  const before = [
    audio.files.encoded(SHOE_SHEET)?.byteLength,
    staged.includes(SHOE_SHEET),
    ready,
  ];
  release();
  const { art } = await play;
  try {
    assert.deepEqual(before, [192, false, 3]);
    assert.equal(ready, 5);
    assert.deepEqual(new Set(props), expected);
    assert.deepEqual(staged.slice(-props.length), props);
    assert.equal(new Set(staged).size, staged.length);
    for (const path of expected) assert.equal(art.get(path).width, 128, path);
    const booked = requests.slice();
    await prepareFight(art, audio, state);
    assert.deepEqual(requests, booked);
    assert.equal(requests.filter((path) => path === SHOE_SHEET).length, 1);
  } finally {
    art.dispose();
  }
  assert.equal(audio.files.cpuBytesOf('image'), 0);
});

void test('a Stroke opening limits verdict decodes to three, rejects broken art and retries from the same seeded loadout', async (t) => {
  const { audio } = await openingRoom(t, 128);
  const save = defaultFurySave();
  const plan = optionsFor(planRun('stroke', save, 7), save);
  const props = verdictPictures(createFury(plan).perks);
  const fetch = globalThis.fetch;
  t.mock.method(globalThis, 'fetch', async (url: string) =>
    props.has(url)
      ? new Response(new Uint8Array(url === SHOE_SHEET ? 2 : 3))
      : fetch(url),
  );
  const decode = globalThis.createImageBitmap;
  let broken = true;
  let decoding = 0;
  let peak = 0;
  let done = 0;
  Object.defineProperty(globalThis, 'createImageBitmap', {
    configurable: true,
    value: async (blob: Blob) => {
      if (broken && blob.size === 2) throw new Error('Bad shoe');
      if (broken || blob.size > 3) return decode(blob);
      peak = Math.max(peak, ++decoding);
      await setImmediate();
      decoding--;
      done++;
      return decode(blob);
    },
  });
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const play = () =>
    prepareFury(audio, plan, (_picture, url, files) => {
      files.bitmap(url)?.close();
    });
  const failed = assert.rejects(play(), /Illustration unavailable/);
  await setImmediate();
  for (const delay of LOAD_POLICY.backoffMs) {
    t.mock.timers.tick(delay);
    await setImmediate();
  }
  await failed;
  assert.equal(audio.files.cpuBytesOf('image'), 0);
  broken = false;
  const { art } = await play();
  try {
    assert.equal(peak, 3);
    assert.equal(done, props.size);
    assert.equal(art.get(SHOE_SHEET).width, 128);
    assert.equal(art.get(FALLOUT_SHEET).width, 128);
  } finally {
    art.dispose();
  }
});
