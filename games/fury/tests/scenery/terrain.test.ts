import assert from 'node:assert/strict';
import test from 'node:test';
import { standardRoute } from '../../src/sim/content/realms';
import { venueAt } from '../../src/sim/content/venues';
import { terrainGraphic } from '../../src/view/arena/terrain';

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

void test('the two encores cover a full tile and leave matching edges even across a context redraw', () => {
  for (let stop = 12; stop < 36; stop++) {
    const { id, level, title } = venueAt(route, stop);
    const tile = terrainGraphic(id, level);
    const redraw = terrainGraphic(id, level);
    assert.deepEqual([tile.width, tile.height], [1024, 360], title);
    assert.deepEqual(paints(redraw), paints(tile), title);
    for (const y of [1, 11, 35, 62, 104, 359]) {
      assert.equal(tile.containsPoint({ x: 0.5, y }), true, title);
      assert.deepEqual(edge(tile, 0.5, y), edge(redraw, 1023.5, y), title);
    }
    tile.destroy();
    redraw.destroy();
  }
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
