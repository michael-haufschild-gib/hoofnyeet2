import assert from 'node:assert/strict';
import test from 'node:test';
import { theatre } from '../support/theatre';
import { standardRoute } from '../../src/sim/content/realms';
import { venueAt } from '../../src/sim/content/venues';
import {
  stopArt,
  stageParts,
  venuePainting,
} from '../../src/view/players/program';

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
