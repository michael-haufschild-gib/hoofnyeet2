/** Dark Carnival. Cut the carriages at their painted hinges. Keep wheel and supports on one texture. */
import { mkdir } from 'node:fs/promises';
import sharp from 'sharp';
import { unspill } from './keyed.mjs';

const source = 'assets/source-art/arcade/scenery';
const output = 'output/arcade';
const clear = '#00000000';
const old = sharp('public/art/dark-carnival.webp');
const tiles = [];

async function sheet(name) {
  const { data, info } = await sharp(source + '/carousel-' + name + '.png')
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  unspill(data);
  return sharp(data, { raw: info });
}

// The outlines overlap at each joint. Leave the brass pivot on the outer layer.
async function mask(image, rect, cut) {
  const [left, top, width, height] = rect;
  const path = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${left} ${top} ${width} ${height}" width="${width}" height="${height}">${cut}</svg>`,
  );
  const { data, info } = await image
    .clone()
    .extract({ left, top, width, height })
    .ensureAlpha()
    .composite([{ input: path, blend: 'dest-in' }])
    .raw()
    .toBuffer({ resolveWithObject: true });
  return sharp(data, { raw: info });
}

async function put(image, left, top, width, height, pad = 0) {
  const input = await image
    .resize(width - pad * 2, height - pad * 2, {
      fit: pad ? 'contain' : 'fill',
      background: clear,
    })
    .png()
    .toBuffer();
  tiles.push({ input, left: left + pad, top: top + pad });
}

const horse = [
  'M194 205 L287 207 L342 184 L365 193 L374 186 L374 170 L384 162 L392 157 L392 146 L402 142 L416 121 L427 105 L427 38 H704 V305 L650 327 L600 328 L514 326 L443 359 L291 354 L277 339 H252 L215 308 L193 289 Z',
  'M80 24 H420 L420 106 L397 121 L375 146 L371 167 L339 184 L310 207 L271 243 L253 287 L202 285 H80 Z',
  'M110 273 L209 285 L237 293 L254 313 L241 341 L268 357 L314 397 L300 453 H102 Z',
  'M390 326 L478 312 L616 311 L633 322 L691 334 V477 H388 Z',
];

const ram = [
  'M941 704 L1007 681 L1046 642 L1080 579 H1450 V740 L1408 789 L1373 799 L1305 780 L1282 786 L1192 846 L1102 831 L1015 791 L950 778 Z',
  'M829 523 H1072 L1058 630 L1029 677 L995 700 L977 730 L958 763 L830 768 Z',
  'M852 770 L976 769 L1009 773 L1063 781 L1077 800 L1054 963 H850 Z',
  'M1132 790 L1226 794 L1276 777 L1370 770 L1456 802 V964 H1132 Z',
];

async function profile(image, x, y, page, cuts) {
  const cells = [
    [0, 0, 160, 88, 0, 0],
    [0, 0, 88, 72, 160, 0],
    [3, 58, 64, 56, 0, 88],
    [72, 58, 88, 56, 64, 88],
  ];
  for (const [index, [dx, dy, w, h, left, top]] of cells.entries()) {
    const cut = await mask(
      image,
      [x + dx * 4, y + dy * 4, w * 4, h * 4],
      `<path d="${cuts[index]}"/>`,
    );
    await put(cut, page + left, top, w, h);
  }
}

async function mount(sheet, box, x, y, w, h) {
  const [left, top, width, height] = box;
  const part = sheet.clone().extract({ left, top, width, height });
  await put(part, x, y, w, h, 4);
}

async function instruments() {
  const body = await sheet('mounts');
  const turn = await sheet('turns');
  await profile(body, 76, 22, 0, horse);
  await profile(body, 824, 518, 252, ram);
  await mount(body, [970, 22, 306, 474], 0, 144, 108, 132);
  await mount(turn, [308, 18, 176, 465], 108, 144, 108, 132);
  await mount(turn, [955, 54, 328, 425], 216, 144, 108, 132);
  await mount(turn, [264, 540, 288, 430], 324, 144, 108, 132);
  await mount(body, [98, 531, 550, 440], 504, 0, 144, 128);
  await mount(turn, [946, 505, 262, 484], 648, 0, 120, 128);
}

async function gondolas() {
  const bucket = await mask(
    old,
    [1325, 377, 28, 34],
    '<path d="M1328 383 Q1338 375 1349 383 L1345 397 Q1341 406 1331 401 L1328 396Z M1333 386 L1330 395 L1336 394 L1337 386 Z M1339 386 L1339 395 L1344 397 L1346 386 Z" fill-rule="evenodd"/>',
  );
  await put(bucket, 436, 144, 28, 34);
  const base = await mask(
    old,
    [1258, 470, 150, 120],
    '<path stroke="white" stroke-width="6" d="M1325 484 L1269 581 M1325 484 L1362 581 M1336 484 L1297 581 M1336 484 L1394 581" /><ellipse cx="1331" cy="485" rx="16" ry="10"/>',
  );
  await put(
    base.linear([0.58, 0.54, 0.72, 1], [12, 7, 13, 0]),
    0,
    276,
    150,
    108,
  );
  const tents = await mask(
    sharp(output + '/midnight-organ.webp'),
    [1230, 498, 186, 92],
    '<path d="M1240 523 L1243 519 L1246 524 L1251 518 L1253 506 L1257 518 L1260 524 L1264 519 L1266 525 L1264 532 H1261 L1263 536 H1254 L1255 588 H1251 L1252 536 H1242 L1244 532 H1241 Z M1329 589 L1343 579 L1362 556 L1365 526 L1368 556 L1385 577 L1415 559 V589 Z" />',
  );
  await put(tents, 160, 276, 186, 92);
  const pole = await mask(
    old,
    [827, 405, 11, 75],
    '<path stroke-width="4.6" stroke="white" d="M831 406 L831 478"/>',
  );
  await put(pole, 474, 144, 11, 75);
  const hook = await mask(
    old,
    [1103, 305, 32, 45],
    '<ellipse cx="1119" cy="330" rx="13.25" ry="17.5"/>',
  );
  await put(hook, 495, 144, 32, 45);
}

// Rectify the painted ellipse before turning the spokes. Bucket pivots run on the outer rim.
async function wheel() {
  let spokes = '';
  for (let i = 0; i < 14; i++) {
    const angle = (i * 360) / 14;
    spokes += `<path transform="rotate(${angle})" d="M-5 0 L0 -96 L5 0"/>`;
  }
  const cut = `<g transform="translate(1333 478) scale(0.88 1)" stroke="white" fill="none">
  <circle r="96" stroke-width="3"/>
  <circle r="90" stroke-width="1.35"/>
  <circle r="54" stroke-width="1.3"/>
  <g stroke-width="1.3">${spokes}</g>
  <circle r="10" fill="white"/>
  </g>`;
  const rim = await mask(old, [1245, 378, 176, 200], cut);
  await put(
    rim.linear([0.26, 0.19, 0.2, 1], [15, 9, 18, 0]),
    544,
    144,
    212,
    212,
  );
  await gondolas();
}

await mkdir(output + '/scenery', { recursive: true });
await sharp(source + '/carousel-clean.png')
  .removeAlpha()
  .webp({ quality: 84, effort: 6, smartSubsample: true })
  .toFile(output + '/midnight-organ.webp');
await instruments();
await wheel();
const create = { width: 768, height: 384, channels: 4, background: clear };
const { data, info } = await sharp({ create })
  .composite(tiles)
  .raw()
  .toBuffer({ resolveWithObject: true });
// The resampler leaves a faint one-texel echo beside the hinges.
for (let p = 3; p < data.length; p += 4) if (data[p] < 6) data[p] = 0;
await sharp(data, { raw: info })
  .webp({ quality: 91, alphaQuality: 100, effort: 5, smartSubsample: true })
  .toFile(output + '/scenery/carousel.webp');
