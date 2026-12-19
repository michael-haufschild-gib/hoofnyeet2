/**
 * Pack cutout puppets for Fury. e.g. node scripts/art/pack-cast.mjs tongues
 * Connected pieces can cross nominal grid boundaries. Assign each silhouette
 * to the nearest cell centre, then lift the complete figure with a clear rim.
 */
import { mkdir, readdir } from 'node:fs/promises';
import sharp from 'sharp';
import { readSheet, tile } from './cast-cells.mjs';

const source = 'assets/source-art/arcade/cast';
const output = 'output/arcade/cast';

// A clean hinge replaces the baked-in rigid part, keeping every other pose.
const inserts = {
  blacktie: ['widow-wax', 1, { 0: 0 }],
  earful: ['hardware', 2, { 7: 1 }],
  injunction: ['hardware', 2, { 0: 0 }],
  peanuts: ['redcoat', 1, { 8: 0 }],
  tender: ['pickle-brain', 1, { 0: 0 }],
  soak: ['fishwife', 1, { 0: 0 }],
  concerto: ['pit', 2, { 0: 0 }],
  encore: ['pit', 2, { 0: 1 }],
  linings: ['bowels', 3, { 0: 0 }],
  seasick: ['bowels', 3, { 5: 1, 9: 2 }],
  chew: ['tick', 2, { 0: 1 }],
  cranky: ['tick', 2, { 1: 0 }],
  buzzed: ['scrubs', 1, { 0: 0 }],
  geriatric: ['strike-zone', 3, { 0: 0, 4: 1, 8: 2 }],
  wound: ['follicles', 2, { 9: 0 }],
  found: ['follicles', 2, { 0: 1 }],
  pant: ['swollen', 2, { 0: 0, 4: 1 }],
  debt: ['outsoles', 2, { 7: 0 }],
  stuffing: ['outsoles', 2, { 3: 1 }],
};

async function pack(name) {
  const [cols, rows, cell] = dimensions(name);
  const sheet = await readSheet(name, cols, rows);
  const [part, across, replacements] = Object.hasOwn(inserts, name)
    ? inserts[name]
    : [null, 0, {}];
  const extra = part ? await readSheet('inserts/' + part, across, 1) : null;
  const tiles = [];
  for (const id of sheet.info.keys()) {
    const sourceIndex = replacements[id];
    const input =
      extra && sourceIndex !== undefined
        ? await tile(extra, sourceIndex, cell)
        : await tile(sheet, id, cell);
    tiles.push({
      input,
      left: (id % cols) * cell + 4,
      top: Math.floor(id / cols) * cell + 4,
    });
  }
  // Ship one atlas for the astronaut and the planet he cracks. No second decode for four props.
  if (name === 'skyhook') {
    const globe = await readSheet('orbital', 4, 3);
    for (let i = 0; i < 4; i++)
      tiles.push({
        input: await tile(globe, 8 + i, cell),
        left: i * cell + 4,
        top: rows * cell + 4,
      });
  }
  const create = {
    width: cell * cols,
    height: cell * Math.ceil(tiles.length / cols),
    channels: 4,
    background: '#0000',
  };
  const result = await sharp({ create })
    .composite(tiles)
    .webp({ quality: 91, alphaQuality: 100, effort: 4, smartSubsample: true })
    .toFile(pathFor(name));
  console.log(name, cell, result.size);
}

function dimensions(name) {
  if (name === 'promotions') return [4, 4, 144];
  if (name === 'veneers') return [2, 2, 240];
  if (name === 'fallout') return [2, 2, 472];
  if (name === 'reactions' || name === 'op-ed') return [3, 2, 192];
  return [4, 3, 144];
}

function pathFor(name) {
  if (name === 'reactions') return 'output/arcade/reactions.webp';
  return output + '/' + name + '.webp';
}

await mkdir(output, { recursive: true });
const list = process.argv.slice(2);
if (!list.length)
  for (const file of await readdir(source))
    if (file.endsWith('.png')) list.push(file.slice(0, -4));
for (const name of list) await pack(name);
