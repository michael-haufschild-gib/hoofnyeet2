import sharp from 'sharp';
import { frontWheel } from './bearing.mjs';
import { crop, MidwayPress } from './studio.mjs';

const p = new MidwayPress(32);

// Only the sky between adjacent curls and the unlit niche behind the yolk need extending.
function bridge(data, stride, x0, x1, y0, y1) {
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const mix = (x - x0) / (x1 - x0);
      for (let c = 0; c < 3; c++) {
        const i = y * stride + c;
        data[i + x * 3] = Math.round(
          data[i + 3 * (x0 - 1)] * (1 - mix) + data[i + x1 * 3] * mix,
        );
      }
    }
  }
}
const { data: plate, info } = await sharp(p.bare)
  .removeAlpha()
  .raw()
  .toBuffer({ resolveWithObject: true });
bridge(plate, info.width * 3, 938, 1006, 114, 161);
for (let y = 324; y < 390; y++) {
  const k = (y - 324) / 66;
  for (let x = 916; x < 1012; x++) {
    for (let c = 0; c < 3; c++) {
      const top = plate[(323 * info.width + x) * 3 + c];
      const base = plate[(375 * info.width + 914) * 3 + c];
      plate[(y * info.width + x) * 3 + c] = Math.round(
        (1 - k) * top + k * base,
      );
    }
  }
}
await p.plate(sharp(plate, { raw: info }));
const crown = await crop(p.picture, [938, 114, 68, 47]);
const { data: brass, info: size } = await crown
  .raw()
  .toBuffer({ resolveWithObject: true });
for (let i = 0; i < brass.length; i += 4) {
  const blue = brass[i + 2] - brass[i];
  brass[i + 3] = Math.round(255 * Math.max(0, Math.min(1, (102 - blue) / 84)));
}
await p.put('finial', sharp(brass, { raw: size }));
const glass = (path) =>
  '<path transform="translate(1128 315) scale(.25)" d="' + path + '"/>';
await p.detail(
  'scope',
  [1134, 349, 124, 109],
  glass(
    'M93 355 L102 333 L163 342 L201 304 L253 306 L300 278 L334 278 L470 203 L491 395 L421 444 Q410 477 334 484 L307 524 L196 545 L91 525Z',
  ),
);
await p.detail(
  'tube',
  [1200, 333, 130, 114],
  glass(
    'M289 305 L505 188 L515 169 L550 158 L580 164 L608 151 L637 148 L647 125 L626 117 L648 96 L677 97 L666 120 L699 158 L715 145 C707 44 815 125 788 200 Q765 229 744 194 L731 203 L731 236 L721 251 L734 277 L718 278 L708 264 L684 277 L637 314 L631 338 L597 348 L568 343 L395 448Z',
  ),
);
await p.detail(
  'pin',
  [1130, 393, 92, 92],
  glass(
    'M89 352 Q87 329 123 327 L153 349 L179 357 L162 396 L178 503 L246 548 Q196 569 201 601 L224 631 L116 635 L137 608 L120 558 L69 556 L55 530 L28 520 L26 506 L61 501 Q30 466 39 430 L31 431 Q32 389 89 352Z',
  ) +
    '<path transform="translate(1128 315) scale(.25)" d="M208 629 Q332 621 292 513" fill="none" stroke="white" stroke-width="13"/>',
);
const dome = (path) =>
  '<path transform="translate(870 280) scale(.333333)" d="' + path + '"/>';
await p.detail(
  'shutter',
  [864, 298, 56, 163],
  dome('M-4 511 L30 164 Q50 94 80 73 Q121 99 128 164 L95 523Z'),
);
await p.detail(
  'other',
  [1006, 298, 56, 163],
  dome('M425 154 Q438 93 469 71 Q498 90 514 173 L569 499 L455 523Z'),
);
await p.detail(
  'cup',
  [896, 362, 137, 118],
  dome(
    'M81 568 L122 349 L116 311 L147 297 L181 306 L201 287 L234 302 L255 291 L283 285 L316 300 L333 297 L364 286 L381 292 L395 300 L438 294 L475 552 L462 581 L81 582Z',
  ),
);
await p.put(
  'orb',
  await frontWheel(p.picture, 188, [965, 373, 44.7, 0, 0, 44.7], (u, v) => [
    u,
    v < -0.05 ? v : -0.05 - (v + 0.05) * 0.47,
  ]),
);
await p.detail(
  'pepper',
  [1153, 425, 11, 11],
  '<circle cx="1158" cy="431" r="3.6"/>',
);
await p.cast('brow', 'brunch', 2, 1);
await p.cast('gasp', 'sprinkles', 2, 0);
await p.cast('spritz', 'lunch', 3, 0);
await p.put(
  'syrup',
  await crop('public/arcade/cast/brunch.webp', [461, 63, 56, 79]),
);
await p.finish();
