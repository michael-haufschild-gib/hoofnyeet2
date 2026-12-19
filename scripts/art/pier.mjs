/**
 * Pack the Ferris wheel and crane from their painted parts. The matching
 * empty masters supply only the gaps left by the moving machinery.
 * Run at repository root. Outputs stay in staging.
 */
import { mkdir } from 'node:fs/promises';
import sharp from 'sharp';

const ART = 'assets/source-art/arcade';
const DEST = 'output/arcade/scenery';
await mkdir(DEST, { recursive: true });

async function atlas(name, width, height, cells) {
  const canvas = { width, height, channels: 4, background: '#00000000' };
  await sharp({ create: canvas })
    .composite(cells)
    .webp({ quality: 91, alphaQuality: 99, effort: 6 })
    .toFile(DEST + '/' + name + '.webp');
}

async function piece(file, rect, shape, feather = 0) {
  const [left, top, width, height] = rect;
  const tile = sharp(file).extract({ left, top, width, height }).ensureAlpha();
  if (!shape) return tile.png().toBuffer();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${left} ${top} ${width} ${height}"><path fill-rule="evenodd" d="${shape}"/></svg>`;
  const mask = sharp(Buffer.from(svg));
  if (feather) mask.blur(feather);
  const input = await mask.png().toBuffer();
  return tile
    .composite([{ input, blend: 'dest-in' }])
    .png()
    .toBuffer();
}

function gaze() {
  return sharp('public/art/sprites/eyeball-up.webp')
    .resize(64, 64)
    .png()
    .toBuffer();
}

async function place(list, left, top, picture) {
  list.push({ left, top, input: await picture });
}

// Unroll two bulbs from the lit hoop. Repeating this arc lets the rim cross
// the wires and the coffin hangers without rotating a single patch of sky.
async function bulbs(original) {
  const rect = { left: 894, top: 102, width: 24, height: 24 };
  const data = await sharp(original)
    .removeAlpha()
    .extract(rect)
    .raw()
    .toBuffer();
  const rim = Buffer.alloc(24 * 12 * 3);
  for (let x = 0; x < 24; x++) {
    const y0 = 110 - x * 0.214;
    for (let y = 0; y < 12; y++) {
      const index = ((Math.round(y0 + y) - rect.top) * 24 + x) * 3;
      data.copy(rim, (y * 24 + x) * 3, index, index + 3);
    }
  }
  return sharp(rim, { raw: { width: 24, height: 12, channels: 3 } })
    .png()
    .toBuffer();
}

async function cabin(file, rect) {
  const shell = await piece(
    file,
    rect,
    'M1157 254 L1187 249 L1205 260 L1224 286 L1230 303 L1227 342 L1237 347 L1235 356 L1227 357 L1227 368 L1181 377 L1161 370 L1147 297Z',
  );
  const velvet = await sharp(file)
    .extract({ left: 857, top: 554, width: 92, height: 14 })
    .resize(104, 146, { fit: 'fill' })
    .png()
    .toBuffer();
  const lining = await piece(
    velvet,
    [0, 0, 104, 146],
    'M20 21L45 19L57 54L53 115L25 121L14 63Z',
  );
  return sharp(shell)
    .composite([{ input: lining }])
    .png()
    .toBuffer();
}

async function wheel() {
  const base = ART + '/scenery/empty-15.png';
  const file = ART + '/places/place-15.png';
  const images = [];
  const clear = await piece(
    base,
    [600, 40, 680, 620],
    'M617 318 Q652 302 670 216 Q698 174 779 147 L787 94 L916 75 L987 58 L1164 104 L1263 267 L1262 555 L1087 638 L680 632 L633 592 Z',
    7,
  );
  await place(images, 0, 0, sharp(clear).resize(544, 496).png().toBuffer());
  await place(
    images,
    550,
    0,
    piece(
      file,
      [796, 250, 220, 228],
      'M808 381 C807 321 854 260 912 256 C971 251 1017 308 1011 365 C1006 425 955 473 900 473 C846 474 807 424 808 381Z',
    ),
  );
  await place(
    images,
    550,
    234,
    piece(
      file,
      [790, 529, 224, 98],
      'M796 573 L831 542 L942 531 L996 538 L1011 575 L998 611 L857 625 L830 619Z',
    ),
  );
  const closed = [1140, 238, 104, 146];
  await place(images, 780, 0, cabin(file, closed));
  await place(
    images,
    780,
    150,
    piece(
      file,
      closed,
      'M1157 254 L1187 250 L1204 291 L1197 359 L1159 365 L1147 298Z',
    ),
  );
  await place(
    images,
    550,
    338,
    piece(
      file,
      [723, 420, 143, 242],
      'M730 659 Q767 541 835 442 L861 457 Q799 568 770 660Z',
    ),
  );
  await place(
    images,
    702,
    338,
    piece(
      file,
      [943, 420, 160, 242],
      'M959 445 L983 423 Q1050 497 1081 657 L1048 657 Q1024 529 959 445Z',
    ),
  );
  await place(images, 0, 506, bulbs(file));
  await place(images, 36, 505, piece(file, [1031, 364, 110, 6]));
  await place(
    images,
    156,
    505,
    piece(
      file,
      [886, 348, 38, 38],
      'M890 365 A15 15 0 1 0 920 365 A15 15 0 1 0 890 365Z',
    ),
  );
  await place(images, 212, 506, gaze());
  await atlas('coffin-wheel', 888, 584, images);
}

// The pearl at the very back is only half visible. Use the uninterrupted
// brass ribs of the nearest egg for its lower half.
async function pearl(file) {
  const crown = await piece(
    file,
    [792, 513, 90, 61],
    'M799 574 Q798 536 829 529 L829 524 Q841 517 850 528 Q870 532 874 574Z',
  );
  const heel = await sharp(crown)
    .flip()
    .extract({ left: 0, top: 0, width: 90, height: 46 })
    .resize(90, 39)
    .png()
    .toBuffer();
  const create = {
    width: 90,
    height: 99,
    channels: 4,
    background: '#00000000',
  };
  return sharp({ create })
    .composite([
      { input: crown, left: 0, top: 0 },
      { input: heel, left: 0, top: 60 },
    ])
    .png()
    .toBuffer();
}

async function emptyNest(file) {
  const raw = { width: 96, height: 86, channels: 3 };
  const wall = await sharp(file)
    .removeAlpha()
    .extract({ left: 909, top: 444, width: 96, height: 86 })
    .raw()
    .toBuffer();
  const fill = Buffer.alloc(wall.length);
  for (let y = 0; y < 86; y++) {
    const row = Math.min(41, y) * 96;
    for (let x = 0; x < 96; x++) {
      const cover = Math.min(1, y / 14);
      for (let c = 0; c < 3; c++) {
        const l = wall[(row + 6) * 3 + c];
        const r = wall[(row + 90) * 3 + c];
        const cap = wall[(x + 96) * 3 + c];
        fill[(y * 96 + x) * 3 + c] = Math.round(
          cap * (1 - cover) + cover * (l + ((r - l) * x) / 95),
        );
      }
    }
  }
  const paint = await sharp(fill, { raw }).blur(2.2).png().toBuffer();
  return piece(
    paint,
    [0, 0, 96, 86],
    'M7 69 L7 35 Q13 5 42 3 L77 5 L92 37 L91 65 L67 68 L51 56 L31 55Z',
    1.5,
  );
}

async function claw() {
  const base = ART + '/scenery/empty-27.png';
  const file = ART + '/places/place-27.png';
  const images = [];
  await place(
    images,
    0,
    0,
    piece(
      base,
      [762, 278, 176, 214],
      'M821 305 L923 298 L929 338 L899 361 L899 395 L915 444 L898 487 L811 485 L804 424 L836 365 L815 351Z',
      3,
    ),
  );
  await carriage(images, file);
  await place(images, 184, 80, pearl(file));
  await place(images, 310, 82, emptyNest(base));
  await place(
    images,
    178,
    187,
    piece(
      file,
      [920, 535, 148, 92],
      'M927 624 C927 576 951 541 998 546 Q1054 548 1055 620 L1041 618 Q1041 562 994 561 Q950 558 943 623Z',
    ),
  );
  await place(
    images,
    335,
    179,
    piece(
      file,
      [870, 474, 164, 93],
      'M873 508 Q901 472 923 502 Q942 481 970 497 L983 506 Q992 493 1014 492 Q1029 496 1031 507 L1031 557 L873 558Z',
    ),
  );
  await place(
    images,
    0,
    218,
    piece(
      file,
      [907, 629, 166, 60],
      'M930 635 Q936 647 952 659 Q979 683 1016 665 L1032 650 L1045 635 L1053 649 L1022 687 L945 687 L925 666Z',
    ),
  );
  await place(images, 418, 88, gaze());
  await atlas('egg-claw', 512, 288, images);
}

async function carriage(images, file) {
  await place(
    images,
    184,
    0,
    piece(
      file,
      [818, 294, 108, 70],
      'M842 307 L886 298 L911 300 Q923 304 921 321 Q919 345 895 345 L883 356 L874 363 L852 363 L833 355 L824 348 L828 330 L842 321Z',
    ),
  );
  await place(
    images,
    300,
    0,
    piece(
      file,
      [847, 350, 30, 63],
      'M856 355 L870 357 L871 399 L876 402 L876 409 L850 410 L850 402 L855 398Z',
    ),
  );
  await place(
    images,
    336,
    0,
    piece(
      file,
      [831, 392, 60, 74],
      'M838 424 L848 398 L874 395 L887 426 L868 441 L864 441 L864 464 L859 464 L860 443 L839 430Z M844 426 L850 407 L859 413 L859 436Z M866 413 L874 406 L881 425 L866 436Z',
    ),
  );
  await place(
    images,
    400,
    0,
    piece(
      file,
      [808, 416, 44, 70],
      'M843 421 L848 430 L843 435 L835 429 Q806 446 832 477 Q800 448 833 427Z',
    ),
  );
  await place(
    images,
    448,
    0,
    piece(
      file,
      [872, 416, 44, 70],
      'M879 420 L890 425 Q922 447 891 477 Q917 446 888 429 L882 434 L875 432Z',
    ),
  );
  await place(images, 300, 72, piece(file, [855, 365, 5, 17]));
}

await wheel();
await claw();
