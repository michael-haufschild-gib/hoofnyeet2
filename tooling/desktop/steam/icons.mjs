import assert from 'node:assert/strict';
import { lstatSync, readFileSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { digest } from '../../portable/identity.mjs';

// A replaced master needs fresh crop and small-size review before reuse.
const sheets = [
  [
    'arcade-icons',
    'assets/source-art/arcade/arcade-icons.png',
    '5cabb8b85b5ebe4849493a13918d9c77b3e48249e08483d6720eebe437fb199b',
  ],
  [
    'kit-active',
    'assets/source-art/arcade/kit-active.png',
    '0232301602a8f4ef1afd525ede497013ffd43da3c50da9f3c21445e76b4dda1c',
  ],
  [
    'kit-body',
    'assets/source-art/arcade/kit-body.png',
    '19efc0b6169fed21130e975ceb9b473914d2839b4bedc66a26fb04a1a9886c7b',
  ],
  [
    'kit-body-2',
    'assets/source-art/arcade/kit-body-2.png',
    'e3f03aaf4055a74a91c3d49bd866f579f4a08ca41273093fab9736c780ab029e',
  ],
  [
    'kit-impact',
    'assets/source-art/arcade/kit-impact.png',
    '22a02cf7a701dd87e68545d01621b05deb0a717e516b3e9908ae621a9769d92e',
  ],
  [
    'kit-impact-2',
    'assets/source-art/arcade/kit-impact-2.png',
    '56abe2643de028c5f4a16954040ca0ff7e7325af6cfd6f284a7f1a03a03756d5',
  ],
  [
    'kit-world',
    'assets/source-art/arcade/kit-world.png',
    'b431008f7c4c99a734a383d4075325eb5986f5ee404a2134ad9cd736e5075bff',
  ],
  [
    'kit-active-2',
    'assets/source-art/arcade/kit-active-2.png',
    '3cb02dc08d5cd2436689b54afa344c623fd51fce8d4928b884c8133070c4aa63',
  ],
  [
    'kit-solar',
    'assets/source-art/arcade/kit-solar.png',
    'f4f049438bbc25dc8ae8a1b891a2c6c77d47a34f6fea05149d427f48ddd3248d',
  ],
  [
    'bank',
    'assets/source-art/arcade/bank.png',
    '15ec5ca22fb41f04449a2873565dcf660e6a383b2637ef596daf06402229c232',
  ],
  [
    'ceremony',
    'assets/source-art/arcade/ceremony.png',
    '09b11e0d0be6a1b13a6c03e6a5a32b42b43b4b727a492c1567b766eb2ecf806f',
  ],
  [
    'crown',
    'assets/source-art/masters/sprites/crown.webp',
    '356552db8c24712f0ef2f5f334942c821fe0a64de71a04ac26c26c202b8cea0e',
  ],
  [
    'sun',
    'public/arcade/acts/sun.webp',
    '0a84dd85079f4d915d6cc4d3aaeee140bc196b7956ba8b6a7b4db7b63579f6c4',
  ],
  [
    'curtain-cup',
    'public/arcade/curtain-cup.webp',
    '501596d54db396935ca50776c501365f9721f99e52f92c646b3e3a687b72a829',
  ],
];

function cell(sheet, index) {
  return [sheet, (index % 3) * 512, Math.floor(index / 3) * 512, 512, 512];
}

// Hand-cut the uneven gutters of the original nine-icon sheet. The other
// illustrations use their original ink, including the Sun's fried face.
const artwork = {
  paste: cell('kit-impact-2', 0),
  flawless: ['arcade-icons', 0, 0, 405, 410],
  untouched: cell('kit-active', 2),
  hattrick: cell('kit-body', 2),
  crown: ['crown', 0, 0, 309, 308],
  fifty: ['arcade-icons', 850, 0, 404, 418],
  carpal: cell('kit-body', 0),
  abattoir: cell('kit-body-2', 5),
  dancer: cell('kit-active-2', 3),
  saint: cell('kit-body', 1),
  monster: cell('kit-impact', 3),
  hoarder: cell('kit-world', 5),
  machinist: cell('kit-active-2', 1),
  charity: cell('kit-impact-2', 3),
  regular: cell('ceremony', 4),
  taxed: cell('kit-world', 2),
  certifiable: cell('kit-body', 4),
  sunset: ['sun', 576, 288, 288, 288],
  seconds: cell('kit-solar', 4),
  overtime: cell('kit-impact', 4),
  tourist: ['arcade-icons', 426, 430, 410, 392],
  dean: cell('ceremony', 0),
  wake: cell('ceremony', 1),
  honours: ['curtain-cup', 0, 0, 512, 512],
  million: ['bank', 0, 0, 627, 627],
};

function readMasters(root) {
  const base = realpathSync(root);
  const masters = new Map();
  for (const [key, name, expected] of sheets) {
    const path = join(base, name);
    assert.equal(realpathSync(path), path, 'Linked icon source ' + name);
    assert.ok(lstatSync(path).isFile(), 'Unsafe icon source ' + name);
    const bytes = readFileSync(path);
    assert.equal(digest(bytes), expected, 'Changed icon source ' + name);
    masters.set(key, bytes);
  }
  return masters;
}

// The kit-body sheet has a faint matte even in the gutters. Clear it
// before measuring the ink, keeping a soft edge up to the original alpha.
function clearBodyMatte(data) {
  const floor = 40;
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] < floor * 2) data[i] = Math.max(0, (data[i] - floor) * 2);
  }
}

// Ignore the colours underneath transparent pixels. Centre every cutout
// independently so thin and wide stickers retain the same outer margin.
function ink(data, { width, height }) {
  let left = width;
  let top = height;
  let right = -1;
  let bottom = -1;
  let count = 0;
  for (let i = 0; i < width * height; i++) {
    if (data[i * 4 + 3] < 8) continue;
    count++;
    const x = i % width;
    const y = Math.floor(i / width);
    left = Math.min(left, x);
    top = Math.min(top, y);
    right = Math.max(right, x);
    bottom = Math.max(bottom, y);
  }
  assert.ok(count < width * height, 'Opaque sticker background');
  const span = right + 1 - left;
  const rise = bottom + 1 - top;
  assert.ok(Math.max(span, rise) >= 240, 'Refusing to enlarge a thumbnail');
  return { left, top, width: span, height: rise };
}

const raw = { width: 256, height: 256, channels: 4 };

async function pair(sheet, bytes, region) {
  const tile = await sharp(bytes)
    .extract(region)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  if (sheet === 'kit-body') clearBodyMatte(tile.data);
  const pixels = await sharp(tile.data, { raw: tile.info })
    .extract(ink(tile.data, tile.info))
    .resize(240, 240, { fit: 'contain', background: '#0000' })
    .extend({ top: 8, left: 8, bottom: 8, right: 8, background: '#0000' })
    .raw()
    .toBuffer();
  const achieved = await sharp(pixels, { raw }).png().toBuffer();
  // Dim RGB only. Fading alpha would wash out the outlines on pale surfaces.
  for (let i = 0; i < pixels.length; i += 4) {
    const y =
      0.2126 * pixels[i] + 0.7152 * pixels[i + 1] + 0.0722 * pixels[i + 2];
    const muted = Math.round(y * 0.7);
    pixels[i] = muted;
    pixels[i + 1] = muted;
    pixels[i + 2] = muted;
  }
  const locked = await sharp(pixels, { raw }).png().toBuffer();
  return { achieved, locked };
}

/** Return private review pairs in memory, without modifying the original art. */
export async function steamIconPairs(root) {
  const masters = readMasters(root);
  const pairs = new Map();
  const hashes = new Set();
  for (const [id, [sheet, left, top, width, height]] of Object.entries(
    artwork,
  )) {
    const bytes = masters.get(sheet);
    assert.ok(bytes, 'Unknown icon source ' + sheet);
    const images = await pair(sheet, bytes, { left, top, width, height });
    hashes.add(digest(images.achieved));
    hashes.add(digest(images.locked));
    pairs.set(id, images);
  }
  assert.equal(hashes.size, pairs.size * 2, 'Duplicate achievement artwork');
  return pairs;
}
