import assert from 'node:assert/strict';
import { test } from 'node:test';
import { realmArt, standardRoute } from '../../../src/sim/content/realms';
import { venueAt } from '../../../src/sim/content/venues';
import { WorldAtmosphere } from '../../../src/view/fx/world-atmosphere';
import { stageParts, venuePainting } from '../../../src/view/players/program';
import type { paintGrid } from '../../../src/view/scenery/paint-grid';
import { Painting } from '../../../src/view/scenery/painting';
import { shaderCanvas } from '../../support/shader-canvas';
import { theatre } from '../../support/theatre';

void test('the flume keeps the nebula batch, adds light only and hands the inherited blend back to the cistern', (t) => {
  shaderCanvas(t);
  const sky = new WorldAtmosphere();
  t.after(() => sky.dispose());
  const shaders = new Set();
  const route = standardRoute();
  const field = sky.view;
  sky.update('reef', 0, 320, 330, 0, false, 1);
  const wet = field.geometry;
  assert.equal(wet.indices.length, 240);
  for (const id of route) {
    sky.update(id, 7.5, 320, 330, 0, false, 1);
    shaders.add(field.shader);
    if (id === 'flume') {
      assert.equal(field.geometry === wet, true);
      assert.equal(field.blendMode, 'add');
      assert.ok(field.alpha > 0 && field.alpha < 0.5);
    } else {
      assert.equal(field.blendMode, 'inherit');
      assert.equal(field.alpha, 1);
    }
  }
  assert.equal(shaders.size, 2);
  sky.update('flume', 0, 1280, 420, 0, true, 0.4);
  assert.equal(field.visible, false);
});

void test('four returning currents reverse or reframe the daylight while both halves of every skeleton keep their registration', async (t) => {
  const art = theatre(t, 1368, 912);
  const route = standardRoute();
  const windows = new Set<number>();
  const ripples = new Set<number>();
  const mouths = new Set<number>();
  const page = stageParts(18);
  if (!page) throw new Error('Missing venue');
  await art.load(page);
  await art.load(realmArt('reef'));
  for (const stop of [17, 41, 65, 89]) {
    const venue = venueAt(route, stop);
    const path = venuePainting(venue);
    await art.load(path);
    const scene = new Painting(art.get(path), art, venue, 0);
    scene.fit(320, 330, 253);
    scene.place(0, 4.43, 3);
    const films = scene.view
      .getChildrenByLabel('flume current', true)
      .filter((m): m is ReturnType<typeof paintGrid> => 'geometry' in m);
    const front = films[0];
    if (!front) throw new Error('Dry level');
    const jaw = scene.view.getChildrenByLabel('jaw', true)[0];
    if (!jaw) throw new Error('Lost skeleton');
    mouths.add(jaw.getBounds().x);
    assert.equal(films.length, 2);
    assert.equal(front.geometry.uvs[0], films[1]?.geometry.uvs[0]);
    windows.add(front.geometry.uvs[0] ?? -1);
    ripples.add(front.geometry.positions[100] ?? -1);
    scene.view.destroy({ children: true, context: true });
  }
  assert.equal(mouths.size, 1);
  assert.equal(windows.size, 4);
  assert.equal(ripples.size, 4);
});
