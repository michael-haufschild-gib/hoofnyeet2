import assert from 'node:assert/strict';
import test from 'node:test';
import { setImmediate } from 'node:timers/promises';
import {
  AssetLoader,
  LOAD_POLICY,
} from '../../../../packages/assets/src/index';
import { FakeMedia, fakePicture } from '../../../../packages/testkit/src/index';
import { FuryPreview } from '../../src/preview';
import { FURY_CATALOG } from '../../src/media';
import { outfitPages } from '../../src/content/outfit';
import { arrivalOutfit } from '../../src/view/pictures';
import { venueAt } from '../../src/sim/content/venues';
import { blankFury, checkpointOf } from '../../src/sim/fresh';
import { FuryLoads, prepareFight, prepareTrip } from '../../src/loads';
import { createFury } from '../../src/sim/sim';
import { DEMOLITION_TARGETS } from '../../src/sim/types/demolition';
import { FuryArt } from '../../src/view/art';
import {
  costumePath,
  stopArt,
  venuePainting,
} from '../../src/view/players/program';
import { knockoutStage } from '../interval/knockout';
import { openingRoom } from '../opening/sound-room';

const sheet = '/arcade/cast/scrap-';

void test('a live crossing reserves and opens one target sheet, then frees its frames with the page', async (t) => {
  const { audio, requests } = await openingRoom(t, 864);
  const art = new FuryArt(audio.files);
  const s = createFury({ seed: 11 });
  const loads = new FuryLoads(art, audio);
  const page = sheet + 'trabant.webp';
  const scrap = () => requests.filter((p) => p.startsWith(sheet));
  try {
    s.stop = 14;
    s.phase = 'pick';
    await art.prepareStop(s.route, 15);
    assert.deepEqual(scrap(), []);
    loads.anticipate(s);
    await loads.idle();
    assert.deepEqual(scrap(), [page]);
    assert.equal(art.ready(page), false);
    assert.equal(audio.files.encoded(page)?.length, 192);
    s.phase = 'travel';
    await prepareTrip(art, audio, s);
    assert.deepEqual(scrap(), [page]);
    const fresh = art.scrap('trabant', 0);
    const engine = art.scrap('trabant', 5);
    assert.equal(engine.source, fresh.source);
    assert.equal(art.scrap('trabant', 5), engine);
    assert.deepEqual(
      [engine.frame.x, engine.frame.y, engine.frame.width, engine.frame.height],
      [576, 288, 288, 288],
    );
    const source = engine.source;
    art.keepTrip(s.route, 15, 'crossfade');
    assert.equal(art.ready(page), false);
    assert.equal(fresh.destroyed, true);
    assert.equal(engine.destroyed, true);
    assert.equal(source.destroyed, true);
    assert.equal(audio.files.encoded(page), null);
    await art.prepareStop(s.route, 15);
    assert.deepEqual(scrap(), [page]);
  } finally {
    loads.dispose();
    art.dispose();
  }
});

void test('each visit up to level 240 selects exactly one demolition sheet for an unpaid crossing and none after settlement', () => {
  const { route } = createFury({ seed: 11 });
  for (let level = 0; level <= 240; level++) {
    const id = DEMOLITION_TARGETS[(level / 15 - 1) % DEMOLITION_TARGETS.length];
    const selected = (when: 'all' | 'travel') =>
      [...stopArt(route, level, when)].filter((p) => p.startsWith(sheet));
    assert.deepEqual(selected('all'), []);
    assert.deepEqual(selected('travel'), id ? [sheet + id + '.webp'] : []);
  }
});

void test('a torn target keeps the crossing closed until the existing Retry path supplies a whole plate', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { route } = createFury({ seed: 26 });
  const page = '/arcade/cast/scrap-challenger.webp';
  const media = new FakeMedia();
  for (const path of [
    ...stopArt(route, 30, 'travel'),
    ...Array.from(outfitPages(arrivalOutfit([], 30)), costumePath),
  ]) {
    media.route(path, fakePicture(144, 144));
  }
  const bad = new Uint8Array(3);
  media.route(page, bad, bad, bad, fakePicture(864, 576));
  const files = new AssetLoader(FURY_CATALOG, media);
  const art = new FuryArt(files);
  t.after(() => art.dispose());
  await art.reserveStop(route, 30);
  const mount = async () => art.prepareStop(route, 30, undefined, 'travel');
  const blocked = assert.rejects(mount(), /Illustration unavailable/);
  for (const delay of LOAD_POLICY.backoffMs) {
    await setImmediate();
    t.mock.timers.tick(delay);
  }
  await blocked;
  art.cancelTrip();
  assert.equal(files.encoded(page), null);
  assert.equal(art.ready(page), false);
  await mount();
  const plate = art.scrap('challenger', 5);
  assert.equal(media.requested(page), 4);
  assert.equal(plate.frame.right, 864);
  assert.equal(plate.frame.bottom, 576);
});

void test('Continue loads both skies and only the unpaid target, then releases that sheet and departing sky', async (t) => {
  const { audio, requests } = await openingRoom(t, 864);
  const art = new FuryArt(audio.files);
  try {
    const before = createFury({ seed: 11 });
    before.stop = 14;
    before.phase = 'travel';
    const resume = checkpointOf(before, 'next');
    const s = blankFury({ seed: before.seed, resume });
    const old = venuePainting(venueAt(s.route, 14));
    const next = venuePainting(venueAt(s.route, 15));
    const preview = new FuryPreview(audio, 'mobile');
    preview.select(
      { seed: before.seed, resume },
      { music: true, effects: true },
    );
    await setImmediate();
    const play = prepareFight(art, audio, s);
    preview.clear();
    await play;
    assert.deepEqual(
      requests.filter((path, index) => requests.indexOf(path) !== index),
      [],
    );
    assert.deepEqual(
      requests.filter((p) => p.startsWith(sheet)),
      [sheet + 'trabant.webp'],
    );
    assert.equal(art.ready(old), true);
    assert.equal(art.ready(next), true);
    const target = art.scrap('trabant', 0);
    art.keepTrip(s.route, s.stop, 'crossfade');
    assert.equal(target.destroyed, true);
    assert.equal(art.ready(old), true);
    art.settleTrip(s);
    assert.equal(art.ready(old), false);
    assert.equal(art.ready(next), true);
  } finally {
    art.dispose();
  }
});

void test('after an opening prop the first real stage frame can retire both the wreck and departing sky without a crossfade', async (t) => {
  const { stage, art } = await knockoutStage(t, true);
  const s = createFury({ seed: 11 });
  s.stop = 15;
  const sky = venuePainting(venueAt(s.route, 14));
  await art.prepareStop(s.route, s.stop, undefined, 'travel');
  const venue = venueAt(s.route, s.stop);
  stage.scenery.show(venue, true);
  assert.equal(stage.scenery.live, undefined);
  stage.scenery.show(venue, false);
  art.keepTrip(s.route, s.stop, 'crossfade');
  assert.equal(art.ready(sky), true);
  assert.equal(stage.frame(0, 0), true);
  art.settleTrip(s);
  assert.equal(art.ready(sky), false);
  assert.equal(stage.frame(0.5, 0), false);
});
