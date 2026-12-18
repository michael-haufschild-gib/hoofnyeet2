/** Cut the Ministry's old telephones, seals and machinery from the actual stage painting. */
import { mkdir } from 'node:fs/promises';
import sharp from 'sharp';

const building = 'public/art/horse-affairs.webp';
const bare = 'assets/source-art/arcade/scenery/office-clean.png';
const judge = 'public/arcade/acts/office-goose.webp';
const output = 'output/arcade';
const clear = '#00000000';
const black =
  'M130 193 Q131 181 153 172 Q163 158 174 154 Q182 153 193 155 Q210 162 214 193 Q217 212 206 218 L196 224 Q189 227 169 221 Q166 252 204 312 L206 312 Q208 294 215 288 L234 279 Q248 278 273 308 Q287 321 281 330 L272 346 L259 352 L239 342 L215 344 L188 349 L168 319 L163 323 L157 319 L157 313 L161 305 Q132 239 130 193 Z';
const red =
  'M1133 503 Q1140 495 1158 491 Q1173 488 1178 503 C1196 550 1194 613 1175 655 L1164 656 Q1144 660 1132 652 Q1128 641 1135 624 Q1141 607 1153 612 L1161 613 C1166 606 1167 568 1162 540 Q1144 546 1140 536 Q1131 512 1133 503Z';
const rose =
  'M330 478 L331 464 Q345 458 354 457 Q353 451 362 447 L364 439 L361 432 C345 419 355 396 373 396 C395 396 402 421 384 432 L380 440 L380 448 Q388 450 387 458 Q401 462 410 469 L410 483 L403 489 L389 488 L346 475 Z';
const gold =
  'M1044 277 L1044 271 L1064 265 L1071 259 L1068 247 C1053 238 1062 214 1079 214 C1098 214 1105 238 1088 246 L1084 260 L1090 266 L1106 273 L1106 280 L1073 269 Z';
const bronze =
  'M1263 562 L1263 545 L1292 538 L1295 527 L1304 522 Q1310 504 1301 494 C1281 474 1302 455 1316 455 C1340 455 1348 480 1330 494 Q1321 506 1325 522 L1332 528 L1333 539 L1360 546 L1360 562 L1355 568 L1309 562 L1271 568 Z';

const props = [
  [0, 0, [120, 144, 176, 216], black],
  [176, 0, [1120, 480, 80, 184], red],
  [256, 0, [321, 388, 96, 108], rose],
  [352, 0, [1256, 450, 112, 120], bronze],
  [256, 112, [1036, 205, 80, 80], gold],
];
const tiles = [];

function svg([x, y, width, height], paths) {
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${width} ${height}" width="${width}" height="${height}">${paths}</svg>`,
  );
}

async function cut(file, rect, paths) {
  const [left, top, width, height] = rect;
  const { data, info } = await sharp(file)
    .extract({ left, top, width, height })
    .ensureAlpha()
    .composite([{ input: svg(rect, paths), blend: 'dest-in' }])
    .raw()
    .toBuffer({ resolveWithObject: true });
  return sharp(data, { raw: info });
}

async function put(left, top, tile) {
  tiles.push({ input: await tile.png().toBuffer(), left, top });
}

// Inpaint only the silhouettes and the cord. Leave the architecture and printed type registered.
async function stage() {
  const frame = [0, 0, 1536, 1024];
  const holes = [
    'M112 230 L180 194 L277 223 L301 351 L272 359 L239 342 L215 345 L160 353 L166 378 L152 382 L154 438 L119 426 L109 414 Z',
    'M1128 498 L1160 486 Q1184 486 1185 515 Q1208 590 1178 657 L1145 658 L1126 657 L1125 615 L1145 605 L1159 608 L1161 544 L1136 547 Z',
    'M327 479 L327 460 L344 456 L344 390 H405 V456 L414 462 V491 L389 489 L346 475 Z',
    'M1040 278 L1040 209 H1109 V282 L1073 269 Z',
    'M1259 566 L1259 541 L1283 531 L1283 450 H1345 V535 L1363 542 V573 L1312 564 Z',
  ];
  const fill = holes.map((d) => `<path d="${String(d)}"/>`).join('');
  const clean = await cut(bare, frame, fill);
  const sky = await sharp(
    svg(frame, '<ellipse cx="202" cy="216" rx="135" ry="101"/>'),
  )
    .blur(14)
    .png()
    .toBuffer();
  const cloud = await sharp(bare)
    .ensureAlpha()
    .composite([{ input: sky, blend: 'dest-in' }])
    .png()
    .toBuffer();
  const restore = [
    { input: cloud, left: 0, top: 0 },
    { input: await clean.png().toBuffer(), left: 0, top: 0 },
  ];
  // Let the two teeth move along the spindle. Its bare metal comes from between the bearings.
  const rod = await sharp(building)
    .extract({ left: 461, top: 578, width: 25, height: 24 })
    .resize(48, 24, { fit: 'fill' })
    .png()
    .toBuffer();
  restore.push({ input: rod, left: 485, top: 579 });
  await sharp(building)
    .composite(restore)
    .webp({ quality: 84, effort: 6, smartSubsample: true })
    .toFile(output + '/ministry-court.webp');
}

async function telephone() {
  const cap = await cut(
    building,
    [166, 149, 64, 80],
    '<ellipse transform="rotate(-16 201 186)" cx="201" cy="186" rx="12" ry="29"/>',
  );
  await put(336, 120, cap);
  // One pitch of the spring sleeve, with a rounded overlap at either end.
  const coil = await cut(
    building,
    [132, 192, 24, 16],
    '<path d="M133 200 C138 207 149 207 145 200 C141 193 139 193 140 197 C142 202 151 195 155 200" fill="none" stroke="white" stroke-width="3.2" stroke-linecap="round"/>',
  );
  await put(226, 304, coil);
  const plug = await cut(
    building,
    [701, 559, 24, 24],
    '<ellipse cx="714" cy="571" rx="7" ry="8"/>',
  );
  await put(250, 304, plug);
}

async function clerk() {
  const bits = [
    [400, 120, 100, [0, 0], ''],
    [0, 216, 88, [288, 0], ''],
    [
      88,
      216,
      64,
      [576, 0],
      'M577 0 H864 V141 L738 146 L700 159 L686 175 L685 187 L707 208 L716 281 H577 Z',
    ],
    [
      152,
      216,
      64,
      [576, 0],
      'M670 165 L696 142 L779 136 L824 142 V261 H740 L700 209 L678 193 Z',
    ],
    [216, 216, 72, [0, 288], ''],
    [288, 216, 80, [288, 288], ''],
    [368, 224, 48, [576, 288], ''],
  ];
  for (const [x, y, w, [left, top], d] of bits) {
    const part = await cut(
      judge,
      [left, top, 288, 288],
      d ? `<path d="${String(d)}"/>` : '<rect width="864" height="576"/>',
    );
    await put(
      x,
      y,
      part
        .resize(w, w)
        .modulate({ saturation: 0.62 })
        .linear([0.75, 0.73, 0.66, 1], [19, 22, 18, 0]),
    );
  }
}

async function printer() {
  await put(
    64,
    304,
    await cut(
      building,
      [484, 574, 44, 32],
      '<path d="M489 580 L496 580 L499 586 L500 592 L499 600 H492 L491 593 L488 588 Z M512 581 H519 L524 594 V601 H517 L515 593 Z"/>',
    ),
  );
  const wheel = await cut(
    building,
    [407, 565, 48, 48],
    '<ellipse cx="432" cy="591" rx="10" ry="21"/>',
  );
  await put(274, 304, wheel);
  const paper = await cut(
    building,
    [460, 544, 64, 40],
    '<path d="M463 547 L519 550 L522 579 L467 581 Q469 572 463 547 Z"/>',
  );
  const seal = await cut(
    building,
    [680, 444, 240, 224],
    '<path d="M764 453 L779 488 Q713 535 752 616 Q775 645 746 659 Q700 671 706 629 Q656 523 764 453Z M843 453 L830 488 Q892 537 855 620 Q840 657 874 661 Q900 658 899 638 Q957 541 843 453 Z"/>',
  );
  const embossed = await seal
    .resize(17, 16)
    .linear([0.75, 0.18, 0.25, 1], [25, 13, 7, 0])
    .png()
    .toBuffer();
  await put(0, 304, paper.composite([{ input: embossed, left: 37, top: 9 }]));
  const writing = await cut(
    building,
    [457, 551, 60, 28],
    '<path d="M461 553 H503 L507 575 H464 Z"/>',
  );
  const { data, info } = await writing
    .raw()
    .toBuffer({ resolveWithObject: true });
  for (let i = 0; i < data.length; i += 4) {
    const y = Math.floor(i / (4 * info.width));
    const visible = y > 9 && y < 17 && data[i + 3] > 0;
    data[i + 3] = visible
      ? Math.max(0, Math.min(128, (198 - data[i + 1]) * 4))
      : 0;
    data[i] = 72;
    data[i + 1] = 51;
    data[i + 2] = 27;
  }
  await put(112, 304, sharp(data, { raw: info }));
}

await mkdir(output + '/scenery', { recursive: true });
await stage();
for (const [x, y, frame, d] of props) {
  await put(x, y, await cut(building, frame, `<path d="${String(d)}"/>`));
}
await telephone();
await clerk();
await printer();
const create = { width: 512, height: 360, channels: 4, background: clear };
await sharp({ create })
  .composite(tiles)
  .webp({ quality: 93, alphaQuality: 100, effort: 5, smartSubsample: true })
  .toFile(output + '/scenery/ministry.webp');
