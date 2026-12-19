/** Pack the second and third tours. Run with node scripts/art/pack-places.mjs. */
import { mkdir, writeFile } from 'node:fs/promises';
import sharp from 'sharp';

const source = 'assets/source-art/arcade/places';
const output = 'output/arcade/places';

async function pack(name) {
  const picture = sharp(source + '/' + name + '.png');
  const { width, height, hasAlpha } = await picture.metadata();
  if (width !== 1536 || height !== 1024 || hasAlpha)
    throw new Error(name + ' must be an opaque 1536 × 1024 painting.');

  // Match the touring backdrops so each decoded sky stays under 5 MiB.
  for (const quality of [82, 79, 76, 73, 70]) {
    const bytes = await picture
      .clone()
      .resize(1368)
      .webp({ quality, effort: 5, smartSubsample: true })
      .toBuffer();
    if (bytes.length < 224 * 1024)
      return writeFile(output + '/' + name + '.webp', bytes);
  }
  throw new Error(name + ' exceeds 224 KiB even at quality 70.');
}

await mkdir(output, { recursive: true });
for (let level = 13; level <= 36; level++) await pack('place-' + level);
