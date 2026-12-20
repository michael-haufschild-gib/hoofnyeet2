import assert from 'node:assert/strict';
import test from 'node:test';
import { AssetLoader } from '../../../../packages/assets/src/index';
import { FakeMedia, fakePicture } from '../../../../packages/testkit/src/index';
import { FURY_CATALOG } from '../../src/media';
import { FuryArt } from '../../src/view/art';
import { STUNT_SHEETS, GUNNER_SHEET } from '../../src/view/footwork/pictures';

void test('smaller stunt cells retain every 288px joint and UV without growing the bitmap or resizing other pictures', async (t) => {
  const media = new FakeMedia();
  const page = STUNT_SHEETS.LRRL;
  const large = STUNT_SHEETS.LLRR;
  const other = '/art/carnage/tooth.webp';
  const sizes = [
    [page, 224],
    [large, 288],
    [GUNNER_SHEET, 192],
    [other, 224],
  ] as const;
  for (const [url, size] of sizes)
    media.route(url, fakePicture(4 * size, 3 * size));
  const files = new AssetLoader(FURY_CATALOG, media);
  const art = new FuryArt(files);
  t.after(() => art.dispose());
  await Promise.all(sizes.map(([url]) => art.load(url)));
  for (const [url, size] of sizes) {
    const full = art.get(url);
    assert.equal(full.source.pixelWidth, 4 * size);
    assert.equal(full.source.pixelHeight, 3 * size);
    assert.equal(full.width, url === other ? 896 : 1152);
    assert.equal(full.height, url === other ? 672 : 864);
    assert.equal(full.uvs.y2, 1);
  }
  for (let i = 0; i < 12; i++) {
    const expected = art.stuntProp('LLRR', i);
    for (const cell of [art.stuntProp('LRRL', i), art.gunner(i)]) {
      assert.deepEqual(cell.uvs, expected.uvs);
      assert.deepEqual(cell.frame, expected.frame);
      assert.equal(cell.width, 288);
      assert.equal(cell.height, 288);
      assert.equal(cell.uvs.x0, (i % 4) / 4);
      assert.equal(cell.uvs.y0, Math.floor(i / 4) / 3);
    }
  }
  assert.equal(art.gunner(11).uvs.y2, 1);
  assert.equal(art.stuntProp('LRRL', 11).uvs.x2, 1);
  assert.equal(art.gunner(8).source, art.get(GUNNER_SHEET).source);
  assert.equal(art.stuntProp('LRRL', 6).source, art.get(page).source);
});
