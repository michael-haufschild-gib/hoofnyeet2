import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { FakeBitmap } from '../../../../packages/testkit/src/index';
import { realmArt, standardRoute } from '../../src/sim/content/realms';
import { FuryArt } from '../../src/view/art';
import { BANNER_PILOT } from '../../src/view/arena/flyby';

const ROUTE = standardRoute();
const FARM = realmArt('farm');
const CANDY = realmArt('candy');

/** Large enough to cover every sheet. Only the network and bitmap decoder are fake. */
function theatre(t: TestContext) {
  t.mock.method(globalThis, 'fetch', async () => new Response('sheet'));
  const original = Object.getOwnPropertyDescriptor(
    globalThis,
    'createImageBitmap',
  );
  const decoded: FakeBitmap[] = [];
  Object.defineProperty(globalThis, 'createImageBitmap', {
    configurable: true,
    value: async () => {
      const sheet = new FakeBitmap(2048, 2048);
      decoded.push(sheet);
      return sheet;
    },
  });
  const art = new FuryArt();
  t.after(() => {
    art.dispose();
    if (original)
      Object.defineProperty(globalThis, 'createImageBitmap', original);
    else Reflect.deleteProperty(globalThis, 'createImageBitmap');
    assert.equal(decoded.filter((b) => b.open).length, 0);
  });
  return art;
}

void test('a trip frees the departing cast, frames and bitmap but keeps its next two stops and the shared pilot', async (t) => {
  const art = theatre(t);
  await art.prepareStop(ROUTE, 0);
  const sheep = art.actor('sheep');
  const pilot = art.actor(BANNER_PILOT);
  const actor = art.actor('hindMan');
  const fold = art.frame('/arcade/pantomime.webp', 0, 0, 44, 52);
  const sky = art.get(FARM);
  const image = sky.source.resource;
  assert.ok(image instanceof FakeBitmap);
  assert.equal(image.open, true);
  await art.prepareActors([BANNER_PILOT]);
  await Promise.all([art.prepareStop(ROUTE, 1), art.prepareStop(ROUTE, 2)]);
  art.keepTrip(ROUTE, 1);
  assert.equal(sky.destroyed, true);
  assert.equal(image.open, false);
  assert.equal(art.get(FARM).width, 1);
  assert.equal(fold.destroyed, true);
  assert.equal(actor.destroyed, true);
  assert.equal(art.actor('sheep'), sheep);
  assert.equal(art.actor(BANNER_PILOT), pilot);
  assert.equal(pilot.destroyed, false);
  assert.equal(art.get(CANDY).width, 2048);
  assert.equal(art.prepareStop(ROUTE, 1), null);
  assert.equal(art.prepareStop(ROUTE, 2), null);
  await art.prepareStop(ROUTE, 0);
  assert.equal(art.get(FARM).width, 2048);
  assert.notEqual(art.actor('hindMan'), actor);
});

void test('a discarded preload cannot repopulate a closed road or poison the return trip', async (t) => {
  const art = theatre(t);
  const first = art.prepareStop(ROUTE, 0);
  art.keepTrip(ROUTE, 1);
  await first;
  assert.equal(art.get(FARM).width, 1);
  await art.prepareStop(ROUTE, 0);
  assert.equal(art.get(FARM).width, 2048);
  art.dispose();
  await art.load(FARM);
  assert.equal(art.get(FARM).width, 1);
});
