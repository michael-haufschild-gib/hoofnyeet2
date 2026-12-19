import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import {
  bitmapTexture,
  type TargetSpec,
} from '../../../../packages/render/src/index';
import { FakeBitmap } from '../../../../packages/testkit/src/index';
import { standardRoute } from '../../src/sim/content/realms';
import { venueAt } from '../../src/sim/content/venues';
import { terrainGraphic } from '../../src/view/arena/terrain';
import { Ground, type GroundHost } from '../../src/view/arena/ground';

const route = standardRoute();

function paints(tile: ReturnType<typeof terrainGraphic>) {
  return tile.context.instructions.flatMap((mark) =>
    mark.action === 'fill' ? [mark.data.style.color] : [],
  );
}

function edge(tile: ReturnType<typeof terrainGraphic>, x: number, y: number) {
  const colours: number[] = [];
  for (const mark of tile.context.instructions) {
    if (mark.action !== 'fill') continue;
    const shapes = mark.data.path.shapePath.shapePrimitives;
    if (shapes.some(({ shape }) => shape.contains(x, y)))
      colours.push(mark.data.style.color);
  }
  return colours;
}

void test('each of the thirty-six venues prints a distinct track and verge for the same twelve underlying worlds', () => {
  const palettes = new Set<string>();
  for (let stop = 0; stop < 36; stop++) {
    const { id, level } = venueAt(route, stop);
    const tile = terrainGraphic(id, level);
    palettes.add(paints(tile).join(','));
    tile.destroy();
  }
  assert.equal(palettes.size, 36);
});

void test('the main tour and both encores fill exactly one tile with matching edges on a context redraw', () => {
  for (let stop = 0; stop < 36; stop++) {
    const { id, level, title } = venueAt(route, stop);
    const tile = terrainGraphic(id, level);
    const redraw = terrainGraphic(id, level);
    assert.deepEqual([tile.width, tile.height], [1024, 360], title);
    assert.deepEqual(paints(redraw), paints(tile), title);
    for (const y of [1, 11, 35, 62, 66, 71, 76, 104, 359]) {
      assert.equal(tile.containsPoint({ x: 0.5, y }), true, title);
      assert.deepEqual(edge(tile, 0.5, y), edge(redraw, 1023.5, y), title);
    }
    tile.destroy();
    redraw.destroy();
  }
});

function strip(t: TestContext) {
  const paper = bitmapTexture(new FakeBitmap(1536, 540), 'paper');
  const prop = bitmapTexture(new FakeBitmap(26, 21), 'prop');
  const prints: number[][] = [];
  const released: string[] = [];
  const host = {
    scope: () => ({
      child: () => {
        let name = '';
        return {
          target({ w, h, label }: TargetSpec) {
            name = label;
            prints.push([w, h]);
            return paper;
          },
          dispose: () => released.push(name),
        };
      },
    }),
  } as unknown as GroundHost;
  const ground = new Ground(host, { common: () => prop });
  t.after(() => {
    ground.dispose();
    ground.view.destroy({ children: true });
    paper.destroy(true);
    prop.destroy(true);
  });
  return { ground, prints, released };
}

void test('the printed track covers the shake margin on both sides of a wrap without rebuilding its batch', (t) => {
  const { ground, prints } = strip(t);
  ground.setRealm('reef', 7);
  for (const half of [354, 512, 601, 1440, 354]) {
    for (const travel of [
      0, 511, 512, 513, 1023.9, 1024, 1024.1, -1840.4, 4011,
    ]) {
      ground.update(half, travel, 1 / 60);
      const tiles = ground.view.children.filter((tile) => tile.visible);
      assert.equal(tiles.length, Math.ceil((2 * half) / 1024) + 1);
      let end = -half;
      for (const tile of tiles) {
        const x = ground.view.x + tile.x;
        assert.ok(x <= end);
        end = x + tile.width;
      }
      assert.ok(end >= half);
    }
  }
  assert.deepEqual(prints, [[1536, 540]]);
});

void test('a nearby knockout lifts the farm crown once and settles it on the same chicken before the next print', (t) => {
  const { ground, prints, released } = strip(t);
  ground.setRealm('farm', 1);
  ground.update(354, 0, 0);
  const crown = ground.view.children[2];
  if (!crown) throw new Error('The farm needs its royal chicken');
  const pose = () => [crown.x + ground.view.x, crown.y, crown.rotation];
  const rest = [173, 91, -0.23];
  ground.jolt(-120);
  ground.update(354, 0, 0.16);
  assert.deepEqual(pose(), rest);
  ground.jolt(120);
  ground.update(354, 0, 0.16);
  assert.equal(crown.y, 80);
  assert.ok(crown.x > 173 && crown.rotation > -0.23);
  ground.jolt(130);
  ground.update(354, 0, 0.24);
  assert.equal(crown.y, 88.5);
  ground.update(354, 0, 0.1);
  assert.deepEqual(pose(), rest);
  ground.update(354, 450, 0.1);
  assert.deepEqual(pose(), [-277, 91, -0.23]);
  assert.deepEqual(prints, [[1536, 540]]);
  ground.setRealm('farm', 25);
  ground.update(354, 0, 0);
  assert.equal(crown.destroyed, true);
  assert.equal(ground.view.children.length, 2);
  assert.deepEqual(released, ['ground:farm']);
});

void test('a single-world daily prints the right show on every lap and restores its wake in overtime', () => {
  const id = 'clock';
  const original = terrainGraphic(id);
  const colours = Array.from({ length: 5 }, (_, stop) => {
    const each = terrainGraphic(id, venueAt([id], stop).level);
    const result = paints(each);
    each.destroy();
    return result;
  });
  assert.deepEqual(colours[0], paints(original));
  assert.notDeepEqual(colours[0], colours[1]);
  assert.notDeepEqual(colours[1], colours[2]);
  assert.deepEqual(colours[3], colours[1]);
  assert.deepEqual(colours[4], colours[2]);
  original.destroy();
});
