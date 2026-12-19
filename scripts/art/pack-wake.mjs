/** Pack the second dozen's cast portraits, souvenirs and finishing boots in source order. */
import { mkdir } from 'node:fs/promises';
import sharp from 'sharp';
import { readSheet, tile, cut } from './cast-cells.mjs';

const gifts = {
  hearse: 'uncle',
  chapel: 'forever',
  pier: 'death-token',
  morgue: 'toe-tag',
  nebula: 'event-shell',
  flume: 'rubber-ducky',
  cistern: 'golden-flush',
  diner: 'last-supper',
  ashes: 'wishbone',
  aviary: 'swan-song',
  crypt: 'jewels',
  noon: 'eclipse',
};
const output = 'output/arcade/';
const background = '#0000';
const press = {
  quality: 89,
  alphaQuality: 100,
  effort: 4,
  smartSubsample: true,
};

async function portrait(world, i) {
  const source = 'assets/source-art/arcade/places/place-' + (13 + i) + '.png';
  await sharp(source)
    .resize(420, 280)
    .webp({ quality: 86 })
    .toFile(output + 'cards/' + world + '.webp');
  const sheet = await readSheet(
    'inserts/mourners-' + (1 + Math.floor(i / 2)),
    3,
    2,
  );
  const pieces = [];
  for (let k = 0; k < 3; k++) {
    const input = await tile(sheet, k + 3 * (i % 2), 224);
    pieces.push({ input, left: 4 + k * 224, top: 4 });
  }
  const create = { width: 672, height: 224, channels: 4, background };
  await sharp({ create })
    .composite(pieces)
    .webp(press)
    .toFile(output + 'post/' + world + '.webp');
}

async function stomp(world, sheet, index) {
  const { data: input, info } = await cut(sheet, index)
    .resize({ width: 434, height: 428, fit: 'inside' })
    .png()
    .toBuffer({ resolveWithObject: true });
  // The floor is 31/32 of the frame; the boot must plant there regardless of its height.
  const create = { width: 448, height: 448, channels: 4, background };
  const left = Math.round((448 - info.width) * 0.5);
  const top = 434 - info.height;
  await sharp({ create })
    .composite([{ input, left, top }])
    .webp(press)
    .toFile(output + 'stomp-' + world + '.webp');
}

for (const group of ['cards', 'post'])
  await mkdir(output + group, { recursive: true });
for (let j = 0; j < 2; j++) {
  const boots = await readSheet('inserts/undertread-' + (j + 1), 3, 2);
  const loot = await readSheet('inserts/coroners-loot-' + (j + 1), 3, 2);
  for (let k = 0; k < 6; k++) {
    const i = j * 6 + k;
    const [world, gift] = Object.entries(gifts)[i];
    await portrait(world, i);
    await cut(loot, k)
      .resize(152, 152, { fit: 'contain', background })
      .webp(press)
      .toFile(output + 'cards/' + gift + '.webp');
    await stomp(world, boots, k);
    console.log(world, gift);
  }
}
