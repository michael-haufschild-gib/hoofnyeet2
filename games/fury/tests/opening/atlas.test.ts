import assert from 'node:assert/strict';
import test from 'node:test';
import { AssetLoader } from '../../../../packages/assets/src/index';
import {
  FakeMedia,
  fakePicture,
  FakeRenderHost,
} from '../../../../packages/testkit/src/index';
import { FURY_CATALOG } from '../../src/media';
import { standardRoute } from '../../src/sim/content/realms';
import { furySim } from '../../src/sim/def';
import { FuryArt } from '../../src/view/art';
import { outfitPages } from '../../src/content/outfit';
import { arrivalOutfit } from '../../src/view/pictures';
import { costumePath, stopArt } from '../../src/view/players/program';
import { wardrobe } from '../../src/view/players/pages';

const ROUTE = standardRoute();
const PARADE = '/arcade/cast/parade.webp';
const SPRINGS = '/arcade/springs.webp';
const REPEAT = '/arcade/cast/ringside.webp';

function rack(mobile: boolean) {
  const media = new FakeMedia();
  for (const index of [48, 89, 90, 96]) {
    for (const page of outfitPages(arrivalOutfit([], index)))
      media.route(costumePath(page), fakePicture(576, 432));
    for (const page of stopArt(ROUTE, index, 'travel'))
      media.route(page, fakePicture(576, page === SPRINGS ? 384 : 432));
  }
  const files = new AssetLoader(FURY_CATALOG, media);
  const art = new FuryArt(
    files,
    mobile ? (_, url) => files.bitmap(url)?.close() : undefined,
  );
  return { files, art, media };
}

void test('mobile Flume keeps full neighbouring pages and guarded active rows through restore and release', async () => {
  const { files, art, media } = rack(true);
  await art.prepareStop(ROUTE, 89, undefined, 'all');
  assert.equal(art.get(PARADE).height, 145);
  assert.equal(art.get(SPRINGS).height, 193);
  assert.equal(art.get(REPEAT).height, 432);
  const body = wardrobe(art, 'groom');
  assert.deepEqual(
    body.map((c) => [c.frame.x, c.frame.y]),
    [
      [0, 1],
      [144, 1],
      [288, 1],
      [432, 1],
    ],
  );
  const face = art.actor('poultrygeist');
  assert.deepEqual([face.frame.x, face.frame.y, face.width], [1, 1, 192]);
  assert.equal((await files.redecode(PARADE)).height, 145);
  assert.equal((await files.redecode(SPRINGS)).height, 193);
  await art.prepareStop(ROUTE, 89, undefined, 'all');
  assert.equal(media.requested(PARADE), 1);
  await art.reserveStop(ROUTE, 90);
  await art.prepareStop(ROUTE, 90, undefined, 'travel');
  art.keepTrip(ROUTE, 90, 'crossfade');
  art.keepTrip(ROUTE, 90);
  assert.equal(body[0]?.destroyed, true);
  assert.equal(face.destroyed, true);
  assert.equal(files.encoded(PARADE), null);
  assert.equal(media.requested(REPEAT), 1);
  assert.equal(wardrobe(art, 'beachBall')[0]?.frame.y, 288);
  await art.prepareStop(ROUTE, 96, undefined, 'travel');
  assert.equal(wardrobe(art, 'costume')[0]?.frame.y, 0);
  assert.equal(media.requested(PARADE), 2);
  art.dispose();
  assert.equal(files.cpuBytes, 0);
});

void test('desktop Flume keeps full costume rows and original first and last cell coordinates', async () => {
  const { art } = rack(false);
  await art.prepareStop(ROUTE, 89, undefined, 'all');
  assert.equal(art.get(PARADE).height, 432);
  assert.equal(art.get(SPRINGS).height, 384);
  assert.equal(wardrobe(art, 'groom')[0]?.frame.y, 288);
  assert.equal(art.actor('poultrygeist').frame.y, 192);
  art.dispose();
});

void test('the returning hatchery keeps its painted egg even when the spring act drops a different prize', async () => {
  const { art } = rack(true);
  await art.prepareStop(ROUTE, 48, undefined, 'all');
  const egg = art.actor('bareEgg');
  const float = art.actor('duckRing');
  assert.deepEqual(
    [egg.frame.x, egg.frame.y, float.frame.x, float.frame.y],
    [0, 192, 192, 0],
  );
  art.dispose();
});

void test('a mobile library request can load different casts on one page concurrently', async () => {
  const { art, media } = rack(true);
  await Promise.all([art.prepareStop(ROUTE, 89), art.prepareStop(ROUTE, 96)]);
  assert.equal(art.get(PARADE).height, 432);
  assert.equal(media.requested(PARADE), 1);
  art.dispose();
});

void test('a costume row outside the mounted cast cannot sample an unrelated neighbour', async () => {
  const { art } = rack(true);
  await art.prepareStop(ROUTE, 89, undefined, 'all');
  assert.throws(() => art.cutout('parade', 0), /parade.webp/);
  assert.throws(() => art.actor('springChicken'), /springs.webp/);
  art.dispose();
});

function fresh(stop: number) {
  const { checkpoint } = furySim.create({ seed: 11 }, []);
  const resume = { ...checkpoint, stop };
  const s = furySim.create({ seed: 11, resume }, []);
  for (let i = 0; i < 76; i++) furySim.step(s, [], []);
  assert.equal(s.phase, 'wave');
  assert.equal(s.enemies.length, 0);
  return s;
}

function stageTrip() {
  const media = new FakeMedia();
  const files = new AssetLoader(FURY_CATALOG, media);
  const host = new FakeRenderHost();
  const art = new FuryArt(files, host.uploads.stageOpening);
  art.attach({ trackPicture() {}, uploads: host.uploads });
  return { media, files, host, art };
}

const CREW = '/arcade/crew.webp';
const DAVY = '/arcade/cast/davy.webp';
const LADS = '/arcade/cast/lads.webp';
const MACHINES = '/arcade/workshop.webp';
const HATS = '/arcade/haberdashery.webp';
const LATER = '/arcade/cast/suds.webp';
const BOSS = '/arcade/acts/shitbeard.webp';

for (const [stop, needed] of [
  [60, [CREW]],
  [90, [LADS, MACHINES, DAVY, HATS]],
] as const) {
  void test(`level ${stop + 1} retries only unbound opening actors after the outgoing painting retires`, async () => {
    const s = fresh(stop);
    const { media, files, host, art } = stageTrip();
    const bound =
      stop === 60 ? '/arcade/cast/wingnuts.webp' : '/arcade/cast/pant.webp';
    const decoded = [BOSS, LATER, bound, ...[...needed].reverse()] as const;
    try {
      for (const path of decoded) {
        media.route(path, fakePicture(576, 432));
        await art.load(path);
      }
      files.bitmap(bound)?.close();
      for (let i = 0; i < decoded.length; i++) art.introPicture();
      assert.equal(art.introPicture(), null);
      art.settleTrip(s);
      const ready = needed.map(() => art.introPicture(s.time)?.source.label);
      assert.deepEqual(ready, needed);
      assert.equal(art.introPicture(s.time), null);
      art.settleTrip(s);
      while (!s.enemies.length && s.step < 160) furySim.step(s, [], []);
      assert.ok(s.enemies.length > 0);
      assert.equal(art.introPicture(s.time), null);
      assert.equal(media.requests.length, decoded.length);
    } finally {
      art.dispose();
      host.dispose();
    }
    assert.equal(files.cpuBytes, 0);
  });
}

void test('a quiet ride gives the sky priority and lets the intro retry declined sheets without another decode', async () => {
  const { media, files, host, art } = stageTrip();
  const sky = '/arcade/places/place-13.webp';
  media.route(sky, fakePicture(1368, 912));
  media.route(CREW, fakePicture(768, 512));
  media.route(DAVY, fakePicture(576, 432));
  try {
    await art.load(sky);
    await art.load(CREW);
    await art.load(DAVY);
    assert.equal(art.ridePicture(sky), null);
    files.bitmap(sky)?.close();
    assert.equal(art.ridePicture(sky), art.get(CREW));
    assert.equal(art.ridePicture(CREW), null);
    files.bitmap(CREW)?.close();
    assert.equal(art.ridePicture(CREW), art.get(DAVY));
    assert.equal(art.ridePicture(DAVY), null);
    assert.equal(art.introPicture(), art.get(DAVY));
    assert.equal(art.introPicture(), null);
    assert.equal(media.requests.length, 3);
    assert.equal(media.bitmaps.length, 3);
  } finally {
    art.dispose();
    host.dispose();
  }
  assert.equal(files.cpuBytes, 0);
});
