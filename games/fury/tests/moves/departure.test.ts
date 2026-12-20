import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { standardRoute } from '../../src/sim/content/realms';
import { FuryArt } from '../../src/view/art';
import { Litter } from '../../src/view/arena/litter';
import { STUNT_SHEETS } from '../../src/view/footwork/pictures';
import { leavingPictures, stopArt } from '../../src/view/players/program';
import { AssetLoader, webMedia } from '../../../../packages/assets/src/index';
import { FakeBitmap } from '../../../../packages/testkit/src/index';
import { FURY_CATALOG } from '../../src/media';

const route = standardRoute();
function fixture(t: TestContext) {
  const requests: string[] = [];
  const files = new AssetLoader(FURY_CATALOG, {
    ...webMedia(),
    async fetch(url) {
      requests.push(url);
      return new Response(new Uint8Array(192));
    },
    async decodeImage() {
      return new FakeBitmap(1152, 864);
    },
  });
  const art = new FuryArt(files);
  const road = new Litter();
  t.after(() => {
    road.view.destroy({ children: true });
    art.dispose();
    assert.equal(files.cpuBytesOf('image'), 0);
  });
  return { art, road, files, requests };
}

void test('leaving level 19 frees the retired cast before any new decodes but protects hidden debris, passing fans, sky, prizes and the next cast', async (t) => {
  const { art, road, files, requests } = fixture(t);
  await art.prepareStop(route, 18);
  const sheep = art.actor('sheep');
  const shared = await art.load(STUNT_SHEETS.LLRR);
  const host = art.frame('/arcade/acts/toaster.webp', 0, 0, 288, 288);
  const linked = art.cutout('suds', 2);
  const source = host.source;
  const other = art.cutout('lads', 0);
  const prop = '/arcade/cast/coldcase.webp';
  road.drop(linked, 24, 80, 72).visible = false;
  await art.reserveStop(route, 19);
  const opening = '/arcade/places/place-20.webp';
  assert.equal(art.ready(opening), false);
  assert.equal(requests.filter((p) => p === opening).length, 1);
  const pending = art.reserve(prop, 'run');
  art.keepTrip(route, 19, { departing: road.view });
  await pending;
  assert.equal(art.ready(opening), false);
  assert.equal(host.destroyed, true);
  assert.equal(source.destroyed, true);
  assert.equal(files.encoded('/arcade/acts/toaster.webp'), null);
  assert.equal(other.destroyed, true);
  assert.equal(linked.destroyed, false);
  assert.equal(art.actor('sheep'), sheep);
  assert.equal(art.actor('siren').width, 224);
  assert.equal(art.actor('captain').width, 192);
  assert.equal(files.encoded(prop)?.length, 192);
  const backdrop = [...leavingPictures(route, 18)];
  assert.deepEqual(
    backdrop.filter((p) => !art.ready(p)),
    [],
  );
  art.cancelTrip();
  await art.prepareStop(route, 19, undefined, 'travel');
  assert.equal(requests.filter((p) => p === opening).length, 1);
  assert.equal(art.prepareStop(route, 19), null);
  road.clear();
  art.keepTrip(route, 19, 'crossfade');
  assert.equal(linked.destroyed, true);
  assert.deepEqual(
    backdrop.filter((p) => !art.ready(p)),
    [],
  );
  art.keepTrip(route, 19);
  assert.deepEqual(
    backdrop.filter((p) => art.ready(p)),
    [],
  );
  assert.equal(art.get(STUNT_SHEETS.LLRR), shared);
  assert.equal(shared.destroyed, false);
  assert.equal(files.encoded(prop)?.length, 192);
});

void test('a milestone crossing keeps only its paid target through the retry and retires the target at intro', async (t) => {
  const { art, road, files, requests } = fixture(t);
  const target = '/arcade/cast/scrap-trabant.webp';
  await art.reserveStop(route, 15);
  art.keepTrip(route, 15, { departing: road.view });
  await art.prepareStop(route, 15, undefined, 'travel');
  const body = art.scrap('trabant', 0);
  art.cancelTrip();
  art.keepTrip(route, 15, { departing: road.view });
  await art.prepareStop(route, 15, undefined, 'travel');
  assert.equal(art.scrap('trabant', 0), body);
  assert.deepEqual(
    requests.filter((p) => p.startsWith('/arcade/cast/scrap-')),
    [target],
  );
  art.keepTrip(route, 15, 'crossfade');
  assert.equal(body.destroyed, true);
  assert.equal(files.encoded(target), null);
});

void test('leaving a first-tour level keeps every borrowed scenery part until the fade completes', async (t) => {
  const { art, road } = fixture(t);
  await art.prepareStop(route, 2);
  art.keepTrip(route, 3, { departing: road.view });
  assert.deepEqual(
    [...stopArt(route, 2)].filter((p) => !art.ready(p)),
    [],
  );
});
