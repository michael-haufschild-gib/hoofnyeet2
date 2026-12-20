import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { realmArt, standardRoute } from '../../../src/sim/content/realms';
import { venueAt } from '../../../src/sim/content/venues';
import {
  stageParts,
  stopArt,
  leavingPictures,
  venuePainting,
} from '../../../src/view/players/program';
import { Painting } from '../../../src/view/scenery/painting';
import type { paintGrid } from '../../../src/view/scenery/paint-grid';
import { waterReady } from '../../../src/view/scenery/water';
import { hangPainting } from '../workshop';
import { theatre } from '../../support/theatre';

const route = standardRoute();
const ocean = realmArt('reef');

async function drowned(t: TestContext, stop = 17) {
  const art = theatre(t, 1368, 912);
  const venue = venueAt(route, stop);
  const parts = stageParts(venue.level);
  if (!parts) throw new Error('Missing venue page');
  await art.load(venuePainting(venue));
  await art.load(parts);
  await art.load(ocean);
  const plate = art.get(venuePainting(venue));
  const scene = new Painting(plate, art, venue, 0.6);
  const fit = hangPainting(t, scene);
  const current = () => {
    const mesh = scene.view
      .getChildrenByLabel('flume current', true)
      .find((x): x is ReturnType<typeof paintGrid> => 'geometry' in x);
    if (!mesh) throw new Error('Missing flume current');
    return mesh;
  };
  return { plate, scene, current, fit, sea: art.get(ocean) };
}

void test('a shuffled flume and its returning performance borrow the reef until the change of scenery', async (t) => {
  for (const stop of [17, 41, 65]) {
    assert.equal(venueAt(route, stop).level, 18);
    assert.ok(stopArt(route, stop).has(ocean));
    assert.ok(leavingPictures(route, stop).has(ocean));
  }
  assert.ok(stopArt(['afterlife'], 1).has(ocean));
  for (const stop of [5, 16, 18, 29, 30])
    assert.equal(stopArt(route, stop).has(ocean), false);
  const art = theatre(t);
  assert.equal(waterReady(18, art), false);
  await art.load(ocean);
  assert.equal(waterReady(18, art), true);
});

void test('the water rises over the original skeleton slide after the dissolve and keeps rolling on the lowest tier', async (t) => {
  const { scene, current, plate, sea } = await drowned(t);
  const mesh = current();
  scene.place(0, 0.1, 3);
  const first = mesh.geometry.positions.slice();
  scene.place(0, 0.6, 3);
  assert.deepEqual(mesh.geometry.positions, first);
  const jaw = scene.view.getChildrenByLabel('jaw', true)[0];
  if (!jaw) throw new Error('Missing waterslide');
  scene.place(0, 2.5, 3);
  const lifted = mesh.geometry.positions.slice();
  assert.notDeepEqual(lifted, first);
  const before = jaw.getBounds().x;
  scene.place(0, 4.47, 3);
  assert.notDeepEqual(mesh.geometry.positions, lifted);
  assert.equal(jaw.getBounds().x, before);
  scene.place(0, 2.5, 0);
  assert.deepEqual(mesh.geometry.positions, lifted);
  const buffer = mesh.geometry.getBuffer('aPosition');
  scene.view.destroy({ children: true, context: true });
  assert.equal(buffer.destroyed, true);
  assert.equal(plate.destroyed, false);
  assert.equal(sea.destroyed, false);
});

void test('a tall and a wide flume keep the moving surface overhead while the seabed remains fixed in the lane', async (t) => {
  const { scene, fit, current } = await drowned(t, 41);
  const mesh = current();
  for (const [width, height] of [
    [320, 480],
    [390, 844],
    [844, 390],
    [1280, 720],
    [2280, 720],
  ] as const) {
    const { lane, ground } = fit(width, height);
    scene.place(0, 4.42, 3);
    const top = mesh.getBounds().minY;
    assert.ok(top <= 0);
    assert.ok(mesh.getBounds().maxY >= ground);
    const p = mesh.geometry.positions.slice();
    const m = mesh.getGlobalTransform();
    scene.place(0, 8.39, 0);
    let moving = 0;
    for (let i = 0; i < p.length; i += 2) {
      const y = (p[i + 1] ?? 0) * m.d + m.ty;
      if (
        mesh.geometry.positions[i] === p[i] &&
        mesh.geometry.positions[i + 1] === p[i + 1]
      )
        continue;
      moving++;
      assert.ok(y < lane);
    }
    assert.ok(moving > 96);
  }
});

void test('the flooded slide keeps the reef floor under its ribs from portrait to ultrawide', async (t) => {
  const { scene, fit, current } = await drowned(t);
  const { positions, uvs } = current().geometry;
  for (const [width, height] of [
    [320, 568],
    [848, 465],
    [1280, 720],
    [2280, 720],
    [4096, 720],
  ] as const) {
    fit(width, height);
    for (const at of [2.5, 9.31]) {
      scene.place(0, at, 3);
      let feet = 0;
      for (let i = 1; i < positions.length; i += 2) {
        if (Math.abs((uvs[i] ?? 0) * 912 - 633) > 0.01) continue;
        assert.ok(Math.abs((positions[i] ?? 0) - 554) < 0.01);
        feet++;
      }
      assert.equal(feet, 24);
    }
  }
});
