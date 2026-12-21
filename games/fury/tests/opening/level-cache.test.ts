import assert from 'node:assert/strict';
import test from 'node:test';
import { GADGETS, PERK_IDS, type PerkId } from '../../src/sim/types/perk-ids';
import { ENCORES } from '../../src/sim/types/special';
import { outfitPages } from '../../src/content/outfit';
import { choosePerk, createFury, rerollPerks } from '../../src/sim/sim';
import { perkTray } from '../../src/sim/gear/loot';
import { setImmediate } from 'node:timers/promises';
import {
  AssetLoader,
  LOAD_POLICY,
} from '../../../../packages/assets/src/index';
import {
  FakeMedia,
  fakePicture,
  FakeRenderHost,
} from '../../../../packages/testkit/src/index';
import { FURY_CATALOG } from '../../src/media';
import { FuryArt } from '../../src/view/art';
import { LOOT_ART } from '../../src/view/gear/loot';
import {
  FALLOUT_SHEET,
  SHOE_SHEET,
  fightPictures,
} from '../../src/view/pictures';
import { theatre } from '../support/theatre';
import { standardRoute } from '../../src/sim/content/realms';
import { venueAt } from '../../src/sim/content/venues';
import {
  BANNER_PILOT,
  costumePath,
  stopArt,
  stageParts,
  venuePainting,
} from '../../src/view/players/program';
import { prepareFury } from '../../src/view/context';
import { FuryLoads, prepareTrip } from '../../src/loads';
import { openingRoom } from './sound-room';
import { fittedSheets, paperSheets } from '../../src/ui/paper/pictures';

const PIANO = '/art/sprites/piano.webp';
const LASER = costumePath('orbital');
const SHARED = [
  SHOE_SHEET,
  FALLOUT_SHEET,
  BANNER_PILOT,
  ...LOOT_ART,
  ...ENCORES.filter((id) => id !== 'orbital').map(costumePath),
];
const FITTINGS = outfitPages([...PERK_IDS, ...GADGETS]);
const WARDROBE = Array.from(FITTINGS, costumePath);

function verifySheets(art: FuryArt, paths: Iterable<string>) {
  for (const path of paths) {
    assert.equal(art.ready(path), true, path);
    assert.equal(art.get(path).width, 128, path);
  }
}

void test('Play caches all possible Farm guests, playable specials, gear offers, death props and prizes before tick zero', async (t) => {
  const { audio, requests } = await openingRoom(t, 128);
  const perks: PerkId[] = ['fridge', 'piano', 'feather', 'pinball'];
  const options = { seed: 11, tutorial: true, perks };
  const s = createFury(options);
  let ready = 0;
  const { art } = await prepareFury(audio, options, undefined, () => {
    ready++;
  });
  try {
    assert.equal(ready, 5);
    const all = [PIANO, ...SHARED, ...WARDROBE];
    verifySheets(art, [...all, ...stopArt(s.route, 0), ...fightPictures(s)]);
    assert.equal(art.ready('/art/candy-crematorium.webp'), false);
    assert.equal(requests.includes('/audio/candy.mp3'), false);
    assert.equal(requests.includes(LASER), false);
    const before = requests.slice();
    await Promise.all(all.map((path) => art.load(path)));
    assert.deepEqual(requests, before);
    assert.equal(new Set(requests).size, requests.length);
  } finally {
    art.dispose();
  }
});

void test('the level 19 pick reserves the laser once and level 20 starts with its full sheet decoded', async (t) => {
  const { audio, requests } = await openingRoom(t, 576);
  const seed = 11;
  const resume = { ...createFury({ seed }).checkpoint, stop: 18 };
  const options = { seed, resume };
  const s = createFury(options);
  const { art } = await prepareFury(audio, options);
  const loads = new FuryLoads(art, audio);
  try {
    assert.equal(requests.includes(LASER), false);
    s.phase = 'pick';
    s.offer = perkTray(s, 0);
    loads.anticipate(s);
    await loads.idle();
    assert.equal(audio.files.encoded(LASER)?.length, 192);
    assert.equal(art.ready(LASER), false);
    choosePerk(s, 0);
    await prepareTrip(art, audio, s);
    assert.equal(art.stunt('orbital').width, 144);
    assert.equal(requests.filter((path) => path === LASER).length, 1);
  } finally {
    loads.dispose();
    art.dispose();
  }
});

const WEATHER = '/arcade/weather.webp';
const GAS = '/art/sprites/bean-propulsion-cloud.webp';
const COLD = '/arcade/cast/coldcase.webp';
const PROMOTION = costumePath('promotions');

void test('Farm keeps every card ready and reserves only the effects in the draw and its paid reroll', async (t) => {
  const { audio, requests } = await openingRoom(t, 128);
  const options = { seed: 2, tutorial: true };
  const s = createFury(options);
  const { art } = await prepareFury(audio, options);
  const loads = new FuryLoads(art, audio);
  const effects = () =>
    requests.filter((path) => [COLD, WEATHER, GAS].includes(path));
  try {
    verifySheets(art, SHARED);
    assert.deepEqual(
      requests.filter((path) => WARDROBE.includes(path)),
      [],
    );
    assert.equal(paperSheets(art.prints.get)['--paper-sidecar'], undefined);
    assert.deepEqual(effects(), []);
    assert.equal(requests.includes(PIANO), false);
    s.phase = 'pick';
    s.tally.coins = 10;
    s.offer = perkTray(s, 0);
    assert.ok(s.offer.includes('frog'));
    loads.anticipate(s);
    await loads.idle();
    assert.deepEqual(effects(), [WEATHER]);
    assert.equal(art.ready(PROMOTION), false);
    assert.equal(audio.files.encoded(PROMOTION)?.length, 192);
    assert.equal(requests.filter((p) => p === PIANO).length, 1);
    assert.equal(rerollPerks(s), true);
    assert.ok(s.offer.includes('fridge'));
    loads.anticipate(s);
    await loads.idle();
    assert.deepEqual(effects(), [WEATHER, COLD]);
    assert.equal(art.ready(COLD), false);
    choosePerk(s, s.offer.indexOf('fridge'));
    await prepareTrip(art, audio, s);
    verifySheets(art, [COLD, PIANO, PROMOTION, costumePath('sidecar')]);
    const pause = fittedSheets(art, s.perks);
    assert.match(pause['--paper-sidecar'] ?? '', /data:image/);
    assert.equal(requests.filter((p) => p === PROMOTION).length, 1);
    assert.equal(requests.filter((p) => p === PIANO).length, 1);
    assert.equal(art.ready(WEATHER), false);
    assert.deepEqual(effects(), [WEATHER, COLD]);
  } finally {
    loads.dispose();
    art.dispose();
  }
});

void test('a restored plague without frog gear reserves the free fridge and offered gas before departure', async (t) => {
  const { audio, requests } = await openingRoom(t, 128);
  const resume = { ...createFury({ seed: 11 }).checkpoint, stop: 8 };
  const options = { seed: 11, resume };
  const s = createFury(options);
  const { art } = await prepareFury(audio, options);
  const loads = new FuryLoads(art, audio);
  try {
    assert.ok(s.muts.includes('plague'));
    assert.deepEqual(s.perks, []);
    verifySheets(art, [WEATHER, PROMOTION]);
    assert.equal(art.ready(COLD), false);
    s.phase = 'pick';
    s.offer = ['beans'];
    loads.anticipate(s);
    await loads.idle();
    const before = requests.length;
    assert.ok(requests.includes(COLD));
    assert.ok(requests.includes(GAS));
    choosePerk(s, 0);
    await prepareTrip(art, audio, s);
    verifySheets(art, [WEATHER, COLD, GAS]);
    assert.deepEqual(
      requests
        .slice(before)
        .filter((path) => [COLD, WEATHER, GAS].includes(path)),
      [],
    );
  } finally {
    loads.dispose();
    art.dispose();
  }
});

const CANDY = '/art/candy-crematorium.webp';

function candyCast() {
  const { route } = createFury({ seed: 11 });
  const media = new FakeMedia();
  for (const path of stopArt(route, 1)) media.route(path, fakePicture(48, 32));
  const files = new AssetLoader(FURY_CATALOG, media);
  const bound: string[] = [];
  const art = new FuryArt(files, (_texture, url) => bound.push(url));
  return { media, files, route, art, bound };
}

void test('a perk screen holds only bytes and the incoming sky registers before its cast on one request each', async () => {
  const { media, files, route, art, bound } = candyCast();
  await art.reserveStop(route, 1);
  assert.equal(media.bitmaps.length, 0);
  assert.equal(art.ready(CANDY), false);
  assert.equal(files.encoded(CANDY)?.length, 8);
  const count = media.requests.length;
  await art.prepareStop(route, 1, undefined, 'travel');
  assert.equal(bound[0], CANDY);
  assert.equal(bound.length, count);
  assert.equal(media.requests.length, count);
  assert.equal(art.get(CANDY).width, 48);
  art.dispose();
  assert.equal(files.cpuBytesOf('image'), 0);
});

void test('a corrupt perk reservation blocks travel until Retry fetches only the damaged file', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { media, files, route, art } = candyCast();
  const damaged = new Uint8Array(3);
  media.route(CANDY, damaged, damaged, damaged, fakePicture(63, 46));
  await art.reserveStop(route, 1);
  const count = media.requests.length;
  const travel = async () => art.prepareStop(route, 1, undefined, 'travel');
  const failed = assert.rejects(travel(), /Illustration unavailable/);
  for (const delay of LOAD_POLICY.backoffMs) {
    await setImmediate();
    t.mock.timers.tick(delay);
  }
  await failed;
  assert.equal(files.encoded(CANDY), null);
  assert.equal(art.ready(CANDY), false);
  await travel();
  assert.equal(media.requested(CANDY), 4);
  assert.equal(media.requests.length, count + 3);
  assert.equal(art.get(CANDY).width, 63);
  art.dispose();
  assert.equal(files.cpuBytesOf('image'), 0);
});

void test('quitting under a perk screen abandons all cast reservations without leaking compressed files', async () => {
  const { media, route, art, files } = candyCast();
  media.holdRequests();
  const loading = art.reserveStop(route, 1);
  await setImmediate();
  assert.equal(media.heldRequests, LOAD_POLICY.parallel);
  art.dispose();
  media.answerRequests();
  await loading;
  assert.equal(files.cpuBytesOf('image'), 0);
  assert.equal(media.bitmaps.length, 0);
  assert.equal(media.requests.length, LOAD_POLICY.parallel);
});

void test('a crossing cancels a stalled unchosen prop and reuses a finished one on a later draw', async () => {
  const { media, files, route, art } = candyCast();
  media.route(COLD, fakePicture(48, 32));
  media.route(GAS, fakePicture(64, 32));
  await art.reserve(COLD, 'run');
  media.holdRequests();
  const stalled = art.reserve(GAS, 'run');
  await setImmediate();
  assert.equal(media.heldRequests, 1);
  art.keepTrip(route, 1, 'crossfade');
  await stalled;
  media.answerRequests();
  assert.equal(files.encoded(GAS), null);
  assert.equal(files.encoded(COLD)?.length, 8);
  assert.equal(media.bitmaps.length, 0);
  await art.load(COLD);
  assert.equal(art.get(COLD).width, 48);
  assert.equal(media.requested(COLD), 1);
  art.dispose();
  assert.equal(files.cpuBytesOf('image'), 0);
});

const ROUTE = standardRoute();

void test('during the L63 exit only the moving set and incoming cast survive, then the last outgoing sky retires', async (t) => {
  const art = theatre(t, 1536, 1024);
  for (const stop of [12, 24, 27, 62]) {
    const old = venueAt(ROUTE, stop);
    const sky = venuePainting(old);
    const set = stageParts(old.level);
    const incoming = stopArt(ROUTE, stop + 1);
    await art.prepareStop(ROUTE, stop);
    await art.prepareStop(ROUTE, stop + 1);
    const leaving = stopArt(ROUTE, stop);
    const retired = [...leaving].filter(
      (path) => path !== sky && path !== set && !incoming.has(path),
    );
    assert.ok(retired.length > 0);
    const images = retired.map((path) => art.get(path));
    art.keepTrip(ROUTE, stop + 1, 'crossfade');
    assert.equal(art.ready(sky), true);
    if (set) assert.equal(art.ready(set), true);
    assert.equal(
      images.filter((texture) => texture.destroyed).length,
      retired.length,
      sky,
    );
    for (const path of incoming) assert.equal(art.ready(path), true, path);
    art.keepTrip(ROUTE, stop + 1);
    assert.equal(art.ready(sky), false);
    for (const path of incoming) assert.equal(art.ready(path), true, path);
  }
});

void test('the first reef keeps actors still playing the outgoing sideshow through the whole crossfade', async (t) => {
  const art = theatre(t);
  await art.prepareStop(ROUTE, 6);
  await art.prepareStop(ROUTE, 7);
  const stopper = art.actor('stopper');
  assert.equal(stopper.width, 224);
  art.keepTrip(ROUTE, 7, 'crossfade');
  assert.equal(art.actor('stopper'), stopper);
  assert.equal(stopper.destroyed, false);
  art.keepTrip(ROUTE, 7);
  assert.equal(stopper.destroyed, true);
});

void test('after a phone crossing the intro offers one unbound sheet at a time and leaves oversized backdrops alone', async () => {
  const media = new FakeMedia();
  const files = new AssetLoader(FURY_CATALOG, media);
  const host = new FakeRenderHost();
  const art = new FuryArt(files, host.uploads.stageOpening);
  const first = '/arcade/pals.webp';
  const second = '/arcade/pals2.webp';
  const ready = '/arcade/flying-pigs.webp';
  media.route(first, fakePicture(576, 384));
  media.route(second, fakePicture(576, 384));
  media.route(ready, fakePicture(576, 384));
  media.route(CANDY, fakePicture(1536, 1024));
  art.attach({ trackPicture() {}, uploads: host.uploads });
  try {
    await art.load(first);
    await art.load(second);
    await art.load(CANDY);
    await art.load(ready);
    files.bitmap(ready)?.close();
    assert.equal(art.introPicture()?.source.label, first);
    assert.equal(art.introPicture()?.source.label, second);
    assert.equal(art.introPicture(), null);
    assert.equal(media.requests.length, 4);
  } finally {
    art.dispose();
    host.dispose();
  }
  assert.equal(files.cpuBytes, 0);
});
