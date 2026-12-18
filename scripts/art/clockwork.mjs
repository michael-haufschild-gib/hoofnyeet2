/**
 * Run from the repo root. Only the patches under the moving pieces come
 * from the bare clock. Keep the stars, carvings and brass of the painting.
 */
import { mkdir } from 'node:fs/promises';
import sharp from 'sharp';

const output = 'output/arcade/scenery';
const full = await sharp('public/arcade/clock.webp')
  .ensureAlpha()
  .png()
  .toBuffer();
const clean = await sharp('assets/source-art/arcade/scenery/clock-clean.png')
  .resize(1368, 912)
  .ensureAlpha()
  .png()
  .toBuffer();
const cells = [];

function put(left, top, input) {
  cells.push({ left, top, input });
}

function area([left, top, width, height]) {
  return { left, top, width, height };
}

/** Coordinates stay in the original painting so pivots and masks agree. */
function stencil(box, shapes) {
  const [x, y, w, h] = box;
  return Buffer.from(
    `<svg width="${w}" height="${h}" viewBox="${x} ${y} ${w} ${h}" xmlns="http://www.w3.org/2000/svg">${shapes}</svg>`,
  );
}

async function lift(source, box, shapes, feather = 0) {
  const mask = sharp(stencil(box, shapes));
  if (feather) mask.blur(feather);
  return sharp(source)
    .extract(area(box))
    .composite([{ input: await mask.png().toBuffer(), blend: 'dest-in' }])
    .png()
    .toBuffer();
}

async function keyed(source, box, opacity) {
  const { left, top, width, height } = area(box);
  const data = await sharp(source).extract(area(box)).raw().toBuffer();
  for (let i = 0; i < data.length; i += 4) {
    const x = left + ((i / 4) % width);
    const y = top + Math.floor(i / 4 / width);
    const a = opacity(data[i], data[i + 1], data[i + 2], x, y);
    data[i + 3] = Math.round(255 * Math.max(0, Math.min(1, a)));
  }
  return sharp(data, { raw: { width, height, channels: 4 } })
    .png()
    .toBuffer();
}

/** The bare sky lacks the reflection of the gears. Match the surrounding blue at both mounts. */
async function sky() {
  const stars = await lift(
    clean,
    [510, 38, 168, 144],
    '<ellipse cx="566" cy="134" rx="51" ry="43" transform="rotate(-23 566 134)"/>' +
      '<ellipse cx="644" cy="69" rx="28" ry="25"/>',
    1.48,
  );
  const raw = { width: 168, height: 144, channels: 4 };
  const data = await sharp(stars).raw().toBuffer();
  for (let i = 0; i < data.length; i += 4) {
    const x = (i / 4) % 168,
      y = Math.floor(i / 672);
    const big = Math.hypot(x - 56, y - 96) / 38;
    const small = Math.hypot(x - 134, y - 31) / 20;
    const glow = 6 + 18 * Math.exp(-big * big) + 16 * Math.exp(-small * small);
    for (let j = 0; j < 3; j++) data[i + j] = Math.min(255, data[i + j] + glow);
  }
  return sharp(data, { raw }).png().toBuffer();
}

async function plates() {
  put(0, 0, await sky());
  put(
    168,
    0,
    await lift(
      clean,
      [266, 296, 144, 112],
      '<path d="M272 318 Q291 319 307 328 L329 348 L363 322 L397 306 L381 339 L357 362 L337 398 L301 398 L292 384 Z"/>' +
        '<path d="M277 316 L308 350 M280 324 L306 351 M376 327 L403 305" stroke="black" stroke-width="8"/>',
      1.75,
    ),
  );
  put(
    312,
    0,
    await lift(
      clean,
      [312, 144, 140, 80],
      '<path d="M321 210 L322 185 L353 166 L377 151 L397 151 L429 163 L447 175 L440 200 L419 204 L392 209 L355 216 L345 205 Z"/>',
      1.45,
    ),
  );
}

/** Shadows under the shafts are separate pieces so the light direction stays fixed as the hands turn. */
async function hand(left, top, shadeX, shadeY, box, d) {
  const path = '<path fill-rule="evenodd" d="' + d + '"/>';
  put(left, top, await lift(full, box, path));
  const shade = path.replace('<path', '<path fill="#612754" opacity=".46"');
  put(
    shadeX,
    shadeY,
    await sharp(stencil(box, shade)).blur(1.4).png().toBuffer(),
  );
}

async function movement() {
  await hand(
    168,
    112,
    260,
    112,
    [318, 296, 92, 84],
    'M328 363 L337 355 Q344 344 351 344 Q351 337 359 337 Q356 326 369 327 L390 315 L371 332 Q377 344 367 344 L361 342 Q357 345 359 349 Q359 355 353 353 Q350 361 346 359 L333 370 Z' +
      'M343 354 L349 354 L350 357 L345 357 Z M352 347 L355 346 L356 350 L353 350 Z M365 331 L368 330 L365 334 Z',
  );
  await hand(
    352,
    80,
    352,
    152,
    [272, 308, 72, 72],
    'M330 364 L318 352 L313 346 Q317 330 303 334 Q292 326 279 318 Q293 335 296 343 Q294 353 306 350 L311 358 L326 370 Z' +
      'M296 332 L303 337 L301 338 L297 336 Z M305 337 Q311 336 309 341 L305 339 Z M301 343 L304 346 L300 346 Z',
  );
  put(
    180,
    196,
    await lift(
      full,
      [313, 351, 32, 32],
      '<ellipse cx="329" cy="367" rx="11.5" ry="11"/>',
    ),
  );
  put(
    280,
    196,
    await lift(
      full,
      [185, 493, 28, 28],
      '<ellipse cx="199" cy="507" rx="11" ry="13"/>',
    ),
  );
  put(
    316,
    196,
    await lift(
      full,
      [321, 281, 16, 32],
      '<path d="M324 283 L330 283 L331 306 L324 306 Z"/>',
    ),
  );
}

async function cuckoo() {
  put(
    100,
    196,
    await lift(
      full,
      [365, 152, 40, 40],
      '<ellipse cx="385" cy="172.5" rx="15.3" ry="15.2"/>',
    ),
  );
  put(
    140,
    196,
    await lift(
      full,
      [402, 163, 40, 40],
      '<ellipse cx="422.5" cy="183.4" rx="15" ry="14.5" transform="rotate(-24 422.5 183.4)"/>',
    ),
  );
  // Extract only bare steel. Clear the rest of the eaves and the tips of the bird's crest.
  put(
    212,
    196,
    await keyed(full, [318, 160, 60, 56], (_r, g, _b, x, y) => {
      if (x < 324 || x > 370 || y < 167 || y > 209) return 0;
      if (x > 331 && y > 205 - (x - 331) * 0.47) return 0;
      if (x < 332 && y < 188) return 0;
      return (g - 35) / 48;
    }),
  );
}

function skyMetal(r, _g, b) {
  return (r - b + 102) / 57;
}

/** Borrow the adjoining cliff. The lantern and snow light its top and foot. */
async function cliff(raw) {
  const data = await sharp(clean)
    .extract(area([274, 543, 88, 88]))
    .raw()
    .toBuffer();
  for (let i = 0; i < data.length; i += 4) {
    const x = ((i / 4) % 88) - 43.5;
    const y = Math.floor(i / 4 / 88) - 43.5;
    const r = Math.hypot(x / 39.6, y / 43.1);
    const lamp = Math.exp(-((x - 19) * (x - 19) + (y + 40) * (y + 40)) / 173);
    const snow = Math.exp(-((x - 17) * (x - 17) + (y - 38) * (y - 38)) / 369);
    data[i] = Math.min(255, data[i] * 0.84 + 196 * lamp + 99 * snow);
    data[i + 1] = Math.min(255, data[i + 1] * 0.67 + 155 * lamp + 68 * snow);
    data[i + 2] = Math.min(255, data[i + 2] * 0.63 + 18 * lamp);
    data[i + 3] = Math.floor(255 * Math.min(1, Math.max(0, (1 - r) * 21)));
  }
  return sharp(data, { raw }).png().toBuffer();
}

/** The lower wheel turns behind the fixed chain, carved eaves and snowy lip. */
async function drive() {
  const box = [381, 482, 88, 88];
  const data = await sharp(clean).extract(area(box)).raw().toBuffer();
  for (let i = 0; i < data.length; i += 4) {
    const x = ((i / 4) % 88) - 44;
    const y = Math.floor(i / 4 / 88) - 44;
    const r = Math.hypot(x / 36.7, y / 41.9);
    // The lantern and snow swallow two sections of the crown. Borrow the
    // opposite teeth from the bare clock, never those on the chain side.
    if (r > 0.8 && r < 1.04 && x > 0 && Math.abs(y) > 20) {
      const donor = 4 * (88 * (44 - y) + 44 - x);
      data[i] = Math.min(255, data[donor] * 1.21);
      data[i + 1] = Math.min(255, data[donor + 1] * 1.21);
      data[i + 2] = data[donor + 2];
    }
    const brass = (data[i] - data[i + 2] + 19) / 55;
    const edge = (1.025 - r) * 32;
    data[i + 3] = Math.round(255 * Math.max(0, Math.min(brass, edge, 1)));
  }
  const raw = { width: 88, height: 88, channels: 4 };
  const wheel = await sharp(data, { raw }).png().toBuffer();
  put(424, 80, wheel);
  put(277, 225, await sharp(wheel).resize(28, 28).png().toBuffer());
  put(424, 168, await cliff(raw));
  put(
    452,
    0,
    await lift(
      full,
      [395, 489, 16, 80],
      '<path d="M400 491 Q404 527 399 567 L406 567 Q407 530 405 491 Z"/>',
      0.35,
    ),
  );
  put(
    468,
    0,
    await lift(
      full,
      [380, 476, 40, 40],
      '<path d="M382 478 L409 478 L400 492 L395 505 L381 508 Z"/>',
      0.55,
    ),
  );
  put(
    468,
    40,
    await lift(
      full,
      [405, 506, 40, 40],
      '<ellipse cx="425" cy="526" rx="10.5" ry="11.5"/>',
    ),
  );
  put(
    352,
    224,
    await lift(
      full,
      [403, 542, 72, 32],
      '<path d="M406 570 Q426 558 435 554 L451 552 L467 555 L472 568 Z"/>',
      1,
    ),
  );
}

async function pins() {
  put(
    316,
    228,
    await lift(
      full,
      [552, 120, 28, 24],
      '<ellipse cx="566" cy="132" rx="10" ry="8" transform="rotate(-25 566 132)"/>',
    ),
  );
  put(
    332,
    196,
    await lift(
      full,
      [634, 59, 20, 20],
      '<ellipse cx="644" cy="69" rx="5" ry="4" transform="rotate(-25 644 69)"/>',
    ),
  );
}

await drive();
await pins();
await plates();
await movement();
await cuckoo();
put(0, 144, await keyed(full, [516, 88, 100, 92], skyMetal));
put(100, 144, await keyed(full, [614, 43, 60, 52], skyMetal));
await mkdir(output, { recursive: true });
await sharp({
  create: { width: 512, height: 256, channels: 4, background: '#00000000' },
})
  .composite(cells)
  .webp({ lossless: true, effort: 6 })
  .toFile(output + '/clockwork.webp');
