import { test } from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { resultPicture, resultPose, coatAt } from '../../src/content/coats';
import { CURTAIN_PIECES } from '../../src/ui/cameos/joints';

function shape(cut: string) {
  const points = [...cut.matchAll(/(-?[\d.]+)%/g)].map(
    (m) => Number(m[1]) * 5.12,
  );
  if (cut.startsWith('circle')) {
    const [radius, x, y] = points;
    return `<circle r="${radius}" cx="${x}" cy="${y}"/>`;
  }
  assert.ok(cut.startsWith('polygon('), cut);
  return `<polygon points="${points.join(' ')}" fill-rule="evenodd"/>`;
}

async function coverage(layers: string[]) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512">${layers.map(shape).join('')}</svg>`;
  return sharp(Buffer.from(svg)).extractChannel(3).raw().toBuffer();
}

void test('the moving parts of all sixteen curtain calls fit back over the original ink without a hole', async () => {
  const files = new Set<string>();
  for (const stop of [0, 3, 6, 9]) {
    for (const deaths of [0, 1, 2, 3]) {
      const fresh = deaths === 3;
      const file = 'public' + resultPicture(stop, fresh, deaths);
      files.add(file);
      const print = CURTAIN_PIECES[coatAt(stop)][resultPose(fresh, deaths)];
      const names = new Set(print.parts.map((p) => p.act));
      assert.equal(names.size, print.parts.length, file);
      assert.ok(names.size >= 2, file);
      const levels = [print, ...print.parts].map((p) => p.style['--cut']);
      const ink = await sharp(file).extractChannel(3).raw().toBuffer();
      const mask = await coverage(levels);
      const gap = ink.findIndex((a, i) => a > 128 && (mask[i] ?? 0) === 0);
      assert.equal(gap, -1, file + ' gap at ' + gap);
    }
  }
  assert.equal(files.size, 16);
});

void test('the mane tips, trophy hoof and kicking leg lift without taking or leaving a second outline', async () => {
  const { buttercup, bubblegum, pistachio, midnight } = CURTAIN_PIECES;
  // Sample painted details away from the overlap at each hinge.
  const marks = [
    [buttercup.cool, 193, 316, 'nod'],
    [pistachio.cool, 141, 310, 'nod'],
    [midnight.cool, 117, 292, 'tail'],
    [bubblegum.cool, 117, 300, 'print'],
    [bubblegum.dizzy, 357, 313, 'print'],
    [bubblegum.dizzy, 437, 268, 'print'],
    [bubblegum.dizzy, 395, 303, 'kick'],
    [pistachio.cup, 325, 244, 'cup'],
    [pistachio.cup, 323, 126, 'print'],
  ] as const;
  for (const [print, x, y, owner] of marks) {
    const lifted = [];
    for (const layer of [print, ...print.parts]) {
      const mask = await coverage([layer.style['--cut']]);
      if ((mask[y * 512 + x] ?? 0) > 128)
        lifted.push('act' in layer ? layer.act : 'print');
    }
    assert.deepEqual(lifted, [owner], 'ink at ' + x + ', ' + y);
  }
});

void test('the winning ticket uses the current coat at the last stop before each wardrobe change', () => {
  assert.deepEqual(
    [2, 5, 8, 11, 14].map((stop) => resultPicture(stop, true, 0)),
    [
      '/arcade/curtain-cup.webp',
      '/arcade/curtain-bubblegum-cup.webp',
      '/arcade/curtain-pistachio-cup.webp',
      '/arcade/curtain-midnight-cup.webp',
      '/arcade/curtain-cup.webp',
    ],
  );
});
