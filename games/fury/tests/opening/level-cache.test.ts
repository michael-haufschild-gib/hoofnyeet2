import assert from 'node:assert/strict';
import test from 'node:test';
import { GADGETS, PERK_IDS } from '../../src/sim/types/perk-ids';
import { ENCORES } from '../../src/sim/types/special';
import { outfitPages } from '../../src/content/outfit';
import { createFury } from '../../src/sim/sim';
import { BANNER_PILOT } from '../../src/view/arena/flyby';
import { setImmediate } from 'node:timers/promises';
import {
  AssetLoader,
  LOAD_POLICY,
} from '../../../../packages/assets/src/index';
import { FakeMedia, fakePicture } from '../../../../packages/testkit/src/index';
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
  costumePath,
  stopArt,
  stageParts,
  venuePainting,
} from '../../src/view/players/program';
import { prepareFury } from '../../src/view/context';
import { openingRoom } from './sound-room';

const SHARED = [
  SHOE_SHEET,
  FALLOUT_SHEET,
  BANNER_PILOT,
  ...LOOT_ART,
  ...ENCORES.map(costumePath),
  ...Array.from(outfitPages([...PERK_IDS, ...GADGETS]), costumePath),
];

function verifySheets(art: FuryArt, paths: Iterable<string>) {
  for (const path of paths) {
    assert.equal(art.ready(path), true, path);
    assert.equal(art.get(path).width, 128, path);
  }
}

void test('Play caches all possible Farm guests, ten specials, gear offers, death props and prizes before tick zero', async (t) => {
  const { audio, requests } = await openingRoom(t, 128);
  const options = { seed: 11, tutorial: true };
  const s = createFury(options);
  let ready = 0;
  const { art } = await prepareFury(audio, options, undefined, () => {
    ready++;
  });
  try {
    assert.equal(ready, 5);
    verifySheets(art, [...SHARED, ...stopArt(s.route, 0), ...fightPictures(s)]);
    assert.equal(art.ready('/art/candy-crematorium.webp'), false);
    assert.equal(requests.includes('/audio/candy.mp3'), false);
    const before = requests.slice();
    await Promise.all(SHARED.map((path) => art.load(path)));
    assert.deepEqual(requests, before);
    assert.equal(new Set(requests).size, requests.length);
  } finally {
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
