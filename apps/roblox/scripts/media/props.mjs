import { local, repo } from '../sources.mjs';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { importGameSource } from '../../../../tooling/portable/runtime.mjs';
const { STUNT_SHEETS, GUNNER_SHEET, FOOTWORK_PICTURES } =
  await importGameSource('games/fury/src/view/footwork/pictures.ts');
const { actorPath, costumePath } = await importGameSource(
  'games/fury/src/view/players/program.ts',
);
const sharp = local('sharp');
/** Master files used for command performers and their props. */
export const sources = FOOTWORK_PICTURES;
/** Resolve the cast list into exact texture selectors and source rectangles. */
export async function bill() {
  const items = [];
  await stuntCells(items);
  for (const id of FOOTWORK_PICTURES) {
    if (id === actorPath('sheep') || !id.startsWith('/art/')) continue;
    const key = id.slice(5, -5);
    items.push({ id: 'm/' + key, path: id, texture: (art) => art.common(key) });
  }
  for (const [page, cell] of [
    ['rotisserie', 1],
    ['rotisserie', 9],
    ['bunker', 6],
    ['napalm', 4],
    ['napalm', 5],
  ]) {
    const path = costumePath(page);
    assert.ok(FOOTWORK_PICTURES.includes(path));
    items.push({
      id: 'm/' + page + '/' + cell,
      path,
      rect: [(cell % 4) * 144, Math.floor(cell / 4) * 144, 144, 144],
      texture: (art) => art.cutout(page, cell),
    });
  }
  return items;
}

async function stuntCells(items) {
  for (const [family, path] of Object.entries({
    ...STUNT_SHEETS,
    gunner: GUNNER_SHEET,
  })) {
    const { width, height } = await sharp(
      join(repo, 'public', path),
    ).metadata();
    const size = width / 4;
    assert.equal(height, 3 * size, 'invalid stunt cell ' + path);
    assert.ok(Number.isInteger(size));
    for (let i = 0; i < 12; i++)
      items.push({
        id: 'm/' + family + '/' + i,
        path,
        rect: [(i % 4) * size, Math.floor(i / 4) * size, size, size],
        texture: (art) =>
          family === 'gunner' ? art.gunner(i) : art.stuntProp(family, i),
      });
  }
}
