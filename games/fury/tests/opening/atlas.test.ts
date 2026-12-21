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
import { Plague } from '../../src/view/arena/rain';
import { RainFrog } from '../../src/view/gear/frogs';
import { isPaintedSprite } from '../support/theatre';
import { outfitPages } from '../../src/content/outfit';
import { arrivalOutfit } from '../../src/view/pictures';
import { costumePath, stopArt } from '../../src/view/players/program';
import { wardrobe } from '../../src/view/players/pages';

const ROUTE = standardRoute();
const PARADE = '/arcade/cast/parade.webp';
const SPRINGS = '/arcade/springs.webp';
const REPEAT = '/arcade/cast/ringside.webp';

function rack(mobile: boolean, stops = [48, 89, 90, 96], route = ROUTE) {
  const media = new FakeMedia();
  for (const index of stops) {
    for (const page of outfitPages(arrivalOutfit([], index)))
      media.route(costumePath(page), fakePicture(576, 432));
    for (const page of stopArt(route, index, 'travel'))
      media.route(page, fakePicture(576, page === SPRINGS ? 384 : 432));
  }
  const files = new AssetLoader(FURY_CATALOG, media);
  const art = new FuryArt(
    files,
    mobile ? (_, url) => files.bitmap(url)?.close() : undefined,
  );
  return { files, art, media };
}

const VIP = '/arcade/streetlight.webp';
const RAIN = '/arcade/weather.webp';
const MUSIC = '/arcade/bandwagon.webp';
const LOOT = '/arcade/understudies.webp';
const TOUR = [
  [VIP, 768, 512, 257, 257],
  [RAIN, 1024, 512, 760, 238],
  [MUSIC, 512, 512, 512, 441],
  [LOOT, 576, 576, 576, 481],
] as const;

function weatherFrames(art: FuryArt) {
  const frog = new RainFrog(art);
  frog.view.destroy({ children: true });
  return [0, 0.4, 0.8].map((roll) => {
    const rain = new Plague(art, () => roll);
    rain.active = true;
    rain.update(0, 200, 300);
    const drop = rain.view.children[0];
    if (!isPaintedSprite(drop)) assert.fail('missing weather');
    const { x, y, width, height } = drop.texture.frame;
    rain.clear();
    rain.view.destroy();
    return [x, y, width, height];
  });
}

void test('level 185 keeps the same guarded VIP, weather and prize pixels through mobile restore and level 186', async (t) => {
  const { art, media, files } = rack(true, [184, 185]);
  t.after(() => art.dispose());
  for (const [path, w, h] of TOUR) media.route(path, fakePicture(w, h));
  await art.reserve(LOOT, 'opening');
  await art.reserveStop(ROUTE, 184);
  await art.prepareStop(ROUTE, 184, undefined, 'all');
  for (const path of [RAIN, MUSIC, LOOT]) await art.load(path);
  let saved = 0;
  for (const [path, w, h, width, height] of TOUR) {
    const sheet = art.get(path);
    assert.deepEqual([sheet.width, sheet.height], [width, height], path);
    saved += (w * h - sheet.width * sheet.height) * 4;
    assert.equal(files.bitmap(path), null);
    const restored = await files.redecode(path);
    assert.deepEqual([restored.width, restored.height], [width, height], path);
  }
  assert.equal(saved, 3_046_588);
  const face = art.actor('smooch');
  assert.equal(face.frame.x, 1);
  assert.equal(
    art.frame(face, 0, 128, 256, 128),
    art.frame(VIP, 512, 128, 256, 128),
  );
  await art.prepareStop(ROUTE, 185, undefined, 'travel');
  art.keepTrip(ROUTE, 185, 'crossfade');
  art.keepTrip(ROUTE, 185);
  assert.equal(art.actor('smooch'), face);
  assert.deepEqual(weatherFrames(art), [
    [259, 1, 238, 236],
    [507, 35, 252, 154],
    [1, 105, 213, 131],
  ]);
  assert.equal(art.frame(LOOT, 528, 432, 48, 48).frame.bottom, 480);
  assert.equal(art.frame(MUSIC, 232, 376, 72, 64).frame.bottom, 440);
  assert.equal(art.frame(MUSIC, 376, 0, 136, 136).frame.right, 512);
  for (const [path] of TOUR) assert.equal(media.requested(path), 1, path);
});

void test('a mobile opening accepts a full weather page already decoded on the title without reloading', async (t) => {
  const { art, media, files } = rack(true);
  const preview = new AbortController();
  t.after(() => art.dispose());
  media.route(RAIN, fakePicture(1024, 512));
  await files.loadFile(RAIN, 'image', {
    owner: preview,
    signal: preview.signal,
  });
  await art.load(RAIN);
  files.release(preview);
  assert.deepEqual(weatherFrames(art)[0], [516, 242, 238, 236]);
  assert.equal(media.bitmaps.length, 1);
  assert.equal(media.requested(RAIN), 1);
});

void test('mobile Flume keeps both neighbouring costume rows through restore and release', async () => {
  const { files, art, media } = rack(true);
  await art.prepareStop(ROUTE, 89, undefined, 'all');
  assert.equal(art.get(PARADE).height, 145);
  assert.equal(art.get(SPRINGS).height, 193);
  assert.equal(art.get(REPEAT).height, 289);
  assert.equal(wardrobe(art, 'aquaPenguin')[0]?.frame.y, 1);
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
  assert.equal(wardrobe(art, 'beachBall')[0]?.frame.y, 145);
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
const BIRD = '/arcade/birdbrain.webp';
const PASSENGERS = [
  [CREW, 768, 512, 513, 257],
  ['/arcade/discotheque.webp', 480, 320, 161, 320],
  ['/arcade/cast/op-ed.webp', 576, 384, 385, 384],
  [REPEAT, 576, 432, 576, 289],
  [BIRD, 576, 384, 193, 193],
  ['/arcade/bearers.webp', 576, 384, 385, 193],
  ['/arcade/carried.webp', 576, 384, 385, 193],
  ['/arcade/cast/handoff.webp', 576, 432, 576, 289],
  ['/arcade/cast/freight.webp', 576, 432, 576, 289],
] as const;

void test('mobile 185 to 186 shares guarded cast strips through retry, restore and a returning porter', async (t) => {
  const { art, media, files } = rack(true, [184, 185, 186, 187]);
  t.after(() => art.dispose());
  for (const [path, w, h] of PASSENGERS) media.route(path, fakePicture(w, h));
  await art.prepareStop(ROUTE, 184, undefined, 'all', 69);
  const cow = art.actor('moonique');
  await art.reserveStop(ROUTE, 185, 69);
  await art.prepareStop(ROUTE, 185, undefined, 'travel', 69);
  art.keepTrip(ROUTE, 185, 'crossfade');
  art.keepTrip(ROUTE, 185);
  const opened = media.bitmaps.length;
  await art.prepareStop(ROUTE, 185, undefined, 'all', 69);
  assert.equal(media.bitmaps.length, opened);
  assert.equal(art.actor('moonique'), cow);
  assert.deepEqual([cow.frame.x, cow.frame.y], [1, 1]);
  assert.equal(art.actor('quack').frame.right, 513);
  assert.equal(art.actor('aquaPenguin').frame.right, 192);
  let saved = 0;
  for (const [path, w, h, width, height] of PASSENGERS) {
    const sheet = art.get(path);
    assert.deepEqual([sheet.width, sheet.height], [width, height], path);
    saved += (w * h - width * height) * 4;
    const restored = await files.redecode(path);
    assert.deepEqual([restored.width, restored.height], [width, height], path);
    assert.equal(media.requested(path), 1);
  }
  assert.equal(saved, 4_646_384);
  const porter = art.actor('yolkPorter');
  art.keepTrip(ROUTE, 186);
  await art.prepareStop(ROUTE, 187, undefined, 'travel', 69);
  assert.equal(art.actor('yolkPorter'), porter);
  assert.equal(art.actor('pigeonPost').frame.right, 384);
  assert.equal(art.actor('eggParcel').frame.right, 384);
  assert.equal(wardrobe(art, 'pigeonPost')[3]?.frame.bottom, 288);
  assert.equal(wardrobe(art, 'eggParcel')[3]?.frame.bottom, 288);
});

void test('a short tour keeps full sheets when a returning visitor outlasts the cropped cast', async (t) => {
  const loop: typeof ROUTE = ['flume', 'cistern'];
  const { art } = rack(true, [184], loop);
  t.after(() => art.dispose());
  await art.prepareStop(loop, 184, undefined, 'all');
  assert.equal(art.get(REPEAT).height, 432);
  assert.equal(wardrobe(art, 'beachBall')[0]?.frame.y, 288);
});

void test('the peacock on level 189 keeps both loose cells for its post-impact gag', async (t) => {
  const { art, media } = rack(true, [188]);
  t.after(() => art.dispose());
  media.route(BIRD, fakePicture(576, 384));
  await art.prepareStop(ROUTE, 188, undefined, 'travel');
  assert.equal(art.actor('peacock').frame.y, 192);
  assert.equal(art.frame(BIRD, 192, 192, 192, 192).frame.right, 384);
  assert.equal(art.actor('plucked').frame.right, 576);
});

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
