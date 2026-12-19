/** Peel the movers off Cheese Moon and Last Supper Club. Run from the checkout root. */
import { mkdir } from 'node:fs/promises';
import sharp from 'sharp';

const space = 'assets/source-art/masters/cheese-moon.webp';
const hall = 'assets/source-art/arcade/feast.png';
const source = 'assets/source-art/arcade/scenery';
const output = 'output/arcade/scenery';
const rat = 'public/arcade/gear/rat.webp';
const metal = 'public/arcade/cast/abduction.webp';

function stencil([x, y, width, height], d) {
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${width} ${height}" width="${width}" height="${height}"><path fill-rule="evenodd" d="${d}"/></svg>`,
  );
}

async function slice(file, rect, d) {
  const [left, top, width, height] = rect;
  const part = sharp(file).extract({ left, top, width, height }).ensureAlpha();
  if (d) part.composite([{ input: stencil(rect, d), blend: 'dest-in' }]);
  return part.png().toBuffer();
}

async function place(pieces, [left, top], original, size) {
  let input = original;
  if (size) {
    const [width, height] = size;
    input = await sharp(original)
      .resize(width, height, { fit: 'fill' })
      .png()
      .toBuffer();
  }
  pieces.push({ input, left, top });
}

async function sheet(id, width, height, pieces) {
  await sharp({
    create: { width, height, channels: 4, background: '#00000000' },
  })
    .composite(pieces)
    .webp({ quality: 89, effort: 6, smartSubsample: true })
    .toFile(output + '/' + id + '-parts.webp');
}

// Keep the original ceiling, skyline, distant planet and cheese registered around the repairs.
async function stage(id, file, clean, width, path) {
  const mask = await sharp(stencil([0, 0, 1536, 1024], path))
    .blur(5)
    .png()
    .toBuffer();
  const repair = await sharp(source + '/' + clean + '.png')
    .ensureAlpha()
    .composite([{ input: mask, blend: 'dest-in' }])
    .png()
    .toBuffer();
  const painted = await sharp(file)
    .composite([{ input: repair }])
    .png()
    .toBuffer();
  await sharp(painted)
    .resize(width)
    .webp({ quality: 84, effort: 6, smartSubsample: true })
    .toFile(output + '/' + id + '-plate.webp');
  return painted;
}

const galaxy =
  'M112 257 L210 216 H272 L347 291 L325 397 L208 373 L130 311 Z M423 390 H510 V458 H423 Z M1016 431 H1130 V516 H1016 Z M1251 322 H1384 V423 H1251 Z';
const saucer =
  'M166 286 Q166 276 213 270 Q222 248 247 252 L249 242 Q243 235 250 236 Q255 238 251 242 L250 253 Q272 256 275 280 Q314 300 314 311 C314 337 163 306 166 286 Z';
const escort =
  'M1271 384 Q1272 378 1299 367 Q1303 353 1316 353 L1316 346 L1315 343 L1317 342 L1318 346 L1317 353 Q1332 353 1336 366 Q1360 370 1361 376 C1360 390 1277 399 1271 386 Z';
const carriage =
  'M1 80 L45 73 L42 52 L38 18 L77 17 L78 30 Q87 25 99 34 L104 38 L114 37 L119 42 L119 56 L110 60 L124 67 L124 86 L122 91 L131 104 L155 100 L155 160 H0 Z';
const crown = 'M74 26 L77 0 H130 L128 28 L116 38 L103 38 L98 34 Q87 25 79 30 Z';
const wave = 'M0 21 H35 L46 47 Q42 61 49 73 L44 75 L21 62 L0 59 Z';
const curl = 'M127 64 L118 49 L119 32 H160 V101 L129 103 L121 92 L130 81 Z';

const cart = [
  [[264, 0], [0, 0, 160, 160], carriage],
  [
    [0, 96],
    [93, 115, 31, 34],
    'M95 132 A13 15 0 1 0 121 132 A13 15 0 1 0 95 132Z',
    [32, 32],
  ],
  [[36, 96], [75, 0, 52, 40], crown],
  [[92, 96], [7, 29, 44, 48], wave],
  [[140, 96], [111, 32, 48, 76], curl],
];
const gripper = [
  [
    [0, 144],
    [327, 352, 46, 46],
    'M329 371 L334 365 Q353 341 367 369 L368 383 Q355 412 330 380 Z',
  ],
  [
    [48, 144],
    [289, 342, 62, 32],
    'M289 342 H350 V359 L342 360 L334 369 L289 371 Z',
  ],
  [
    [192, 96],
    [292, 376, 60, 32],
    'M292 378 L330 378 L345 387 L350 392 V408 H292 Z',
  ],
  [
    [192, 136],
    [367, 359, 24, 26],
    'M367 363 L383 359 Q391 364 388 380 L370 384 Z',
  ],
];

async function moon() {
  await stage('moon', space, 'silent-orbit', 1536, galaxy);
  const pieces = [];
  await place(pieces, [0, 0], await slice(space, [160, 230, 160, 96], saucer));
  await place(
    pieces,
    [162, 0],
    await slice(space, [1266, 337, 96, 64], escort),
  );
  for (const [at, rect, d, size] of cart)
    await place(pieces, at, await slice(rat, rect, d), size);
  for (const [at, rect, d] of gripper)
    await place(pieces, at, await slice(metal, rect, d));
  await sheet('moon', 428, 192, pieces);
}

const banquet =
  'M259 -4 H683 L673 120 L785 265 L804 404 L743 427 L735 519 L755 565 L746 578 L696 615 L610 632 L576 678 L231 670 L201 571 L228 530 L151 492 L144 407 L119 351 L159 232 L241 143 Z';
const canopy =
  'M179 343 L186 324 C203 252 239 212 306 172 L312 168 L334 157 L338 138 L344 136 L345 131 L354 130 L351 152 L363 149 L361 143 Q361 137 370 140 L375 143 Q385 142 388 125 Q394 103 429 98 L428 92 L438 82 L448 85 L467 96 L459 82 L458 76 Q439 77 448 58 L464 52 L470 48 L477 47 L480 36 L489 31 L498 40 L503 42 L511 53 C538 51 531 87 515 78 L521 75 L516 65 L500 82 L505 85 L512 92 L531 87 L538 98 Q577 102 583 131 L588 139 L599 134 L602 145 L609 148 L611 139 L624 137 L628 156 L645 165 L644 158 L652 158 L653 170 Q725 213 759 310 L763 321 Q794 359 734 376 L735 391 L719 395 L717 381 C566 425 169 406 179 343 Z M389 141 L447 130 L471 127 L462 112 L452 109 L395 129 Z M508 125 L575 137 L565 120 L538 109 L514 111 Z';
const drum =
  'M266 601 L256 548 L244 510 L229 507 L226 498 Q204 491 189 497 L186 490 L177 489 L178 474 L170 469 L173 456 L177 454 L176 448 L183 443 L186 432 L193 430 L203 420 L220 414 L226 422 L239 416 L251 420 L251 431 Q262 428 259 442 L256 463 L269 469 L273 481 Q302 500 328 515 L329 532 Z';
const drumBack =
  'M347 488 L334 482 L333 473 L302 477 L293 472 L293 466 L289 454 L292 448 L289 443 L296 431 L307 419 L318 422 L326 410 L339 407 L343 413 L355 414 L364 420 L360 448 L369 454 L373 463 L391 476 L377 494 L357 500 Z';
const roast =
  'M257 612 C284 546 350 509 401 479 L420 469 L431 463 L448 455 L461 449 L469 443 L494 440 L520 448 L532 454 L543 452 L562 460 L582 471 L602 479 L627 518 L588 567 L560 596 L564 637 L514 635 L493 622 L475 610 L451 624 L428 632 L348 629 L329 608 L303 599 L280 603 L269 622 Z';
const head =
  'M552 551 L590 537 L604 524 L616 519 L634 512 L636 506 L649 506 L656 515 L667 522 L673 545 Q694 547 698 561 L699 565 L680 565 L676 569 L691 579 L687 589 L655 590 L669 567 L648 576 L628 564 L613 583 L577 578 L565 581 Z';
const whisker =
  'M576 568 Q577 547 599 557 L601 564 Q593 554 588 569 Q593 583 617 576 Q615 562 624 560 Q625 577 647 574 L655 569 L673 567 Q663 597 620 587 Q584 596 576 568 Z';
const curlRight =
  'M668 570 Q678 557 698 565 Q724 576 724 556 Q722 539 711 548 L713 554 Q699 547 714 541 Q737 538 728 568 Q717 593 683 578 Z';
const platter =
  'M208 619 L216 610 L226 609 L236 598 L253 601 L266 609 L275 585 L291 584 L306 590 L321 600 L341 611 L359 626 L390 637 L429 631 L447 626 L461 620 L475 611 L490 625 L511 631 L555 636 L604 637 V649 H208 Z';

async function rope(long) {
  const r = long ? [478, 0, 20, 32] : [557, 0, 12, 96];
  const d = long
    ? 'M482 0 L492 0 Q500 8 491 16 Q499 26 493 32 H483 Q475 25 484 16 Q478 8 482 0 Z'
    : 'M559 0 H566 V96 H559 Z';
  const tile = await slice(hall, r, d);
  const count = long ? 15 : 5;
  const stack = Array.from({ length: count }, (_, i) => ({
    input: tile,
    top: i * r[3],
    left: 0,
  }));
  return sharp({
    create: { width: r[2], height: 480, channels: 4, background: '#00000000' },
  })
    .composite(stack)
    .png()
    .toBuffer();
}

const food = [
  [[0, 0], [172, 20, 608, 392], canopy],
  [[457, 0], [240, 436, 392, 212], roast],
  [[457, 160], [164, 408, 180, 200], drum],
  [[593, 160], [280, 400, 112, 112], drumBack],
  [[593, 246], [548, 496, 192, 104], head],
  [[298, 295], [564, 540, 112, 56], whisker],
  [[383, 295], [664, 536, 72, 56], curlRight],
];

async function feast() {
  const plate = await stage('feast', hall, 'missing-dinner', 1368, banquet);
  const pieces = [];
  for (const [at, rect, d] of food) {
    await place(pieces, at, await slice(hall, rect, d), [
      rect[2] * 0.75,
      rect[3] * 0.75,
    ]);
  }
  const tray = await slice(plate, [208, 542, 396, 108], platter);
  await place(pieces, [0, 295], tray, [297, 81]);
  await place(
    pieces,
    [683, 160],
    await slice('public/art/sprites/eye.webp', [0, 0, 93, 96]),
    [42, 44],
  );
  await place(pieces, [752, 0], await rope(false), [6, 360]);
  await place(pieces, [759, 0], await rope(true), [9, 360]);
  await sheet('feast', 768, 384, pieces);
}

await mkdir(output, { recursive: true });
await moon();
await feast();
