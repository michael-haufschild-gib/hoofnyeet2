import assert from 'node:assert/strict';
import { type TestContext, test } from 'node:test';
import { bitmapTexture } from '../../../../packages/render/src/index';
import { FakeBitmap } from '../../../../packages/testkit/src/index';
import { Waterworks } from '../../src/view/scenery/water';
import type { paintGrid } from '../../src/view/scenery/paint-grid';

function water(
  t: TestContext,
  realm: ConstructorParameters<typeof Waterworks>[0],
) {
  const width = realm === 'afterlife' ? 1536 : 1368;
  const picture = bitmapTexture(new FakeBitmap(width, (width * 2) / 3), realm);
  const ring =
    realm === 'afterlife'
      ? bitmapTexture(new FakeBitmap(160, 160), 'lifering')
      : undefined;
  const works = new Waterworks(realm, picture, ring);
  t.after(() => {
    works.view.destroy({ children: true });
    picture.destroy(true);
    ring?.destroy(true);
  });
  return works;
}

function isGrid(
  node: Waterworks['view'] | null,
): node is ReturnType<typeof paintGrid> {
  return node !== null && 'geometry' in node && 'texture' in node;
}

function layer(w: Waterworks, name: Parameters<typeof paintGrid>[1]) {
  const result = w.view.getChildByLabel(name, true);
  if (!isGrid(result)) throw new Error('Missing water layer ' + name);
  return result;
}

void test('a dissolve admits the moving water only after the painting is opaque', (t) => {
  const w = water(t, 'reef');
  const panel = layer(w, 'pennants').parent;
  if (!panel) throw new Error('No water panel');
  w.frame(0.58, 0, 0.62, 0.6);
  assert.equal(panel.visible, false);
  w.frame(0.75, 0, 0.62, 0.6);
  assert.equal(panel.visible, true);
  assert.ok(Math.abs(panel.alpha - 0.5) < 0.001);
  w.frame(0, 0, 0.62, 0);
  assert.equal(panel.alpha, 1);
});

void test('every current rewinds to the same vertices after a resize and a tier drop, retaining one batched grid per layer', (t) => {
  for (const realm of ['reef', 'gut', 'afterlife'] as const) {
    const w = water(t, realm);
    const flow = layer(w, realm === 'reef' ? 'swell' : 'runoff');
    const spray = layer(w, 'spray');
    const points = flow.geometry.positions;
    w.frame(1.57, 0, 0.72, 0);
    assert.equal(flow.batched, true);
    assert.equal(spray.batched, true);
    const surge = points.slice();
    const drops = spray.geometry.positions.slice();
    w.frame(2, 3, 0.72, 0);
    assert.notDeepEqual(surge, points);
    assert.notDeepEqual(drops, spray.geometry.positions);
    if (realm !== 'reef') assert.equal(layer(w, 'spindrift').visible, false);
    w.frame(3.5, 3, 0.5, 0);
    w.frame(1.57, 0, 0.72, 0);
    assert.equal(points, flow.geometry.positions);
    assert.deepEqual(surge, points);
    assert.deepEqual(drops, spray.geometry.positions);
    if (realm !== 'reef') assert.equal(layer(w, 'spindrift').visible, true);
  }
});

void test('the reef pennant stays nailed to its pin while the loose tail follows the current', (t) => {
  const w = water(t, 'reef');
  const cloth = layer(w, 'pennants').geometry.positions;
  w.frame(0.6, 1, 0.65, 0);
  const row = 2 * 11 * 2;
  w.view.position.set(684, 30);
  w.view.scale.set(-0.5, 0.5);
  const peg = layer(w, 'pennants').toGlobal({
    x: cloth[row] ?? 0,
    y: cloth[row + 1] ?? 0,
  });
  assert.deepEqual([peg.x, peg.y], [70, 182]);
  const tail = cloth[row + 17];
  w.frame(1.9, 1, 0.65, 0);
  assert.deepEqual([cloth[row], cloth[row + 1]], [1228, 304]);
  assert.notEqual(cloth[row + 17], tail);
});

void test('both terraces of each gut fall stay inside the lips and the jets stop before the fighting lane', (t) => {
  const w = water(t, 'gut');
  const points = layer(w, 'runoff').geometry.positions;
  for (let tick = 0; tick < 120; tick++) {
    w.frame(tick / 60, 0, 0.5, 0);
    for (let i = 0; i < points.length; i += 2) {
      const x = points[i] ?? 0;
      const y = points[i + 1] ?? 0;
      assert.ok((x >= 98 && x <= 223) || (x >= 1230 && x <= 1367));
      assert.ok(y >= 310 && y <= 456);
    }
  }
});

void test('discarding a leisure pool destroys the ribbon buffers and leaves the shared backdrop intact', (t) => {
  const w = water(t, 'afterlife');
  const flow = layer(w, 'runoff');
  const shared = flow.texture;
  const buffers = [...flow.geometry.buffers];
  w.view.destroy({ children: true, context: true });
  assert.deepEqual(
    buffers.map((b) => b.destroyed),
    [true, true, true],
  );
  assert.equal(shared.destroyed, false);
});

void test('the lifering rides both banks of the pink flume, kicks up a jet and strikes the pool beak first', (t) => {
  const w = water(t, 'afterlife');
  const ring = layer(w, 'lifering');
  const fan = layer(w, 'splashdown');
  const xy = ring.geometry.positions;
  const middle = () => {
    const centre = (5 * 5 + 2) * 2;
    return [xy[centre] ?? 0, xy[centre + 1] ?? 0] as const;
  };
  w.frame(0.38, 3, 0.675, 0);
  const [left, first] = middle();
  assert.ok(left > 769 && left < 777 && first > 431 && first < 444);
  w.frame(1.29, 3, 0.675, 0);
  const [right, second] = middle();
  assert.ok(right > 879 && right < 883 && second > 501 && second < 510);
  w.frame(2.06, 3, 0.675, 0);
  assert.equal(fan.visible, true);
  assert.ok(Math.min(...fan.geometry.positions) < 563);
  w.frame(2.34, 3, 0.675, 0);
  const [x, crest] = middle();
  assert.ok(x > 751 && x < 759 && crest > 477 && crest < 499);
  assert.equal(fan.visible, false);
  w.frame(2.74, 3, 0.675, 0);
  assert.ok((xy[1] ?? 0) > (xy.at(-1) ?? 0));
  w.frame(2.86, 3, 0.675, 0);
  assert.equal(fan.visible, true);
  assert.ok(Math.min(...fan.geometry.positions) < 580);
  w.frame(2.86, 3, 0.5, 0);
  for (let i = 1; i < xy.length; i += 2) assert.ok((xy[i] ?? 0) <= 512);
  w.frame(4.1, 3, 0.675, 0);
  assert.deepEqual([ring.visible, fan.visible], [false, false]);
});

void test('a squeeze of the first gut arch stretches a hanging drop, then releases it onto the fold underneath', (t) => {
  const w = water(t, 'gut');
  const wall = layer(w, 'folds').geometry.positions;
  const bile = layer(w, 'bile').geometry.positions;
  const top = (4 * 9 + 4) * 2 + 1;
  const tip = 29;
  w.frame(1.08, 3, 0.67, 0);
  const collar = wall[1];
  assert.equal(bile[1], wall[top]);
  assert.ok((bile[tip] ?? 0) > 238);
  w.frame(1.45, 3, 0.67, 0);
  assert.ok((bile[1] ?? 0) > 254);
  assert.ok((bile[tip] ?? 0) < 289);
  assert.equal(wall[1], collar);
  w.frame(1.6, 3, 0.67, 0);
  assert.equal(bile[tip], 289);
  const spray = bile.subarray(32, 64).filter((_, i) => i % 2 === 1);
  assert.ok(Math.min(...spray) < 280);
  assert.ok(Math.max(...spray) < 289);
  w.frame(1.08, 3, 0.67, 0);
  assert.equal(bile[1], wall[top]);
});
