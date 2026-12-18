import assert from 'node:assert/strict';
import test from 'node:test';
import {
  composeSkin,
  skinAttachment,
  slotAt,
} from '../../../../packages/rig/src/index';
import { PONY_COATS } from '../../src/rigs/pony';
import { compiledPony } from './compiled-pony';

// Landmarks measured on each sheet at native resolution, independent
// of the transparent margin, open jaw, dangling tongue or gum bubble.
const BRIDLES = [
  ['head', 387, 457, 166, 161, 209],
  ['offended-head', 320, 296, 112, 127, 181],
  ['face:wail', 192, 192, 82, 84, 97],
  ['face:grin', 192, 192, 75, 87, 101],
  ['face:shades', 192, 192, 73, 88, 102],
  ['face:skull', 192, 192, 77, 89, 99],
  ['face:spring', 192, 192, 64, 86, 96],
  ['face:singed', 192, 192, 67, 103, 95],
  ['face:smirk', 192, 192, 73, 84, 107],
  ['face:strain', 192, 192, 67, 85, 94],
  ['face:cackle', 192, 192, 70, 84, 101],
  ['face:spiral', 192, 192, 73, 86, 100],
  ['face:feral', 192, 192, 75, 79, 101],
  ['face:bubble', 192, 192, 60, 84, 79],
  ['face:wink', 192, 192, 74, 82, 100],
  ['face:trumpet', 192, 192, 68, 84, 95],
  ['face:smitten', 192, 192, 70, 82, 100],
  ['face:aghast', 192, 192, 75, 81, 102],
  ['face:roar', 192, 192, 72, 81, 101],
  ['face:purse', 192, 192, 71, 81, 97],
] as const;

void test('every coat holds the helmet stud within a pixel of its resting point and keeps its brim within two through each expression', () => {
  const r = compiledPony();
  const head = slotAt(r, 'head');
  for (const coat of PONY_COATS) {
    const skin = composeSkin(r, [coat]);
    for (const [key, w, h, x, y, brim] of BRIDLES) {
      const a = skinAttachment(r, skin, head, r.attachmentIndex.get(key) ?? -1);
      if (a?.type !== 'region') throw new Error(key);
      const dx = a.x + a.w * (x / w - a.pivot[0]) + 5;
      const dy = a.y + a.h * (y / h - a.pivot[1]) + 12.75;
      const width = (a.w * brim) / w;
      assert.ok(
        Math.hypot(dx, dy) < 1,
        `${coat} ${key} stud moved by ${dx},${dy}`,
      );
      assert.ok(Math.abs(width - 38) < 2, `${coat} ${key} brim ${width}`);
    }
  }
});
