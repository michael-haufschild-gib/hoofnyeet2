/** Borrowed Farm's sky and fields. Keep the title card intact, free the mill, weathercock and cumulus. */
import { mkdir } from 'node:fs/promises';
import sharp from 'sharp';
import { unspill } from './keyed.mjs';

const input = 'assets/source-art/arcade/scenery';
const output = 'output/arcade';
await mkdir(output + '/scenery', { recursive: true });
await sharp(input + '/farm-hill.png')
  .resize(1368, 912)
  .removeAlpha()
  .webp({ quality: 82, effort: 6 })
  .toFile(output + '/borrowed-farm-sky.webp');

const { data, info } = await sharp(input + '/cloud-banks.png')
  .ensureAlpha()
  .raw()
  .toBuffer({ resolveWithObject: true });
unspill(data);
const cuts = [
  [0, 78, 793, 484],
  [796, 78, 740, 484],
  [0, 660, 817, 248],
  [817, 660, 719, 248],
];
const sky = await Promise.all(
  cuts.map(async ([left, top, width, height], i) => ({
    input: await sharp(data, { raw: info })
      .extract({ left, top, width, height })
      .resize(512, i < 2 ? 336 : 176, { fit: 'fill' })
      .png()
      .toBuffer(),
    left: (i % 2) * 512,
    top: i < 2 ? 0 : 336,
  })),
);
await sharp({
  create: { width: 1024, height: 512, channels: 4, background: '#00000000' },
})
  .composite(sky)
  .webp({ quality: 87, alphaQuality: 100, effort: 6 })
  .toFile(output + '/scenery/clouds.webp');
