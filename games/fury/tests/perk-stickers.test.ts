import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import test from 'node:test';
import sharp from 'sharp';
import { PERKS } from '../src/sim/gear/perks';

void test('each of the 47 perks has its own small square sticker with no neighbouring sprites in the cut', async () => {
  const paths = PERKS.map((perk) => '/arcade/gear/' + perk.id + '.webp');
  assert.equal(new Set(paths).size, 47);
  for (const name of paths) {
    const src = await fs.readFile('public' + name);
    const { data, info } = await sharp(src)
      .extractChannel(3)
      .raw()
      .toBuffer({ resolveWithObject: true });
    const { width, height } = info;
    assert.equal(width, height, name);
    assert.ok(width >= 160 && width <= 240, name);
    assert.ok(src.length < 15000, name);
    let solid = 0;
    for (const [i, a] of data.entries()) {
      if (a < 45) continue;
      const x = i % width,
        y = Math.floor(i / width);
      assert.ok(x > 1 && y > 1 && x < width - 2 && y < height - 2, name);
      solid++;
    }
    assert.ok(solid > width * height * 0.15, name);
  }
});
