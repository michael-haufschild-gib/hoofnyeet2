import assert from 'node:assert/strict';
import test from 'node:test';
import { AssetLoader, webMedia } from '../../../../packages/assets/src/index';
import { FakeBitmap } from '../../../../packages/testkit/src/index';
import { FURY_CATALOG } from '../../src/media';
import { blankFury } from '../../src/sim/fresh';
import { FuryArt } from '../../src/view/art';
import {
  FOOTWORK_PICTURES,
  STUNT_SHEETS,
  GUNNER_SHEET,
} from '../../src/view/footwork/pictures';
import { commonPictures } from '../../src/view/pictures';

const pages = new Set([...Object.values(STUNT_SHEETS), GUNNER_SHEET]);
function counter() {
  const paths: string[] = [];
  let peak = 0;
  const pending = new Set<string>();
  const files = new AssetLoader(FURY_CATALOG, {
    ...webMedia(),
    async fetch(url) {
      paths.push(url);
      if (pages.has(url)) pending.add(url);
      peak = Math.max(peak, pending.size);
      return new Response('loaded');
    },
    async decodeImage() {
      return new FakeBitmap(1152, 864);
    },
  });
  const art = new FuryArt(files, (_, url) => pending.delete(url));
  return { art, files, paths, high: () => peak };
}
void test('a new game waits for every act without queueing oversized sheets for an undecided title', async (t) => {
  const { art, files, paths, high } = counter();
  t.after(() => art.dispose());
  const state = blankFury({ seed: 11 });
  assert.deepEqual(
    commonPictures(state).filter((p) => pages.has(p)),
    [],
  );
  await art.prepareCommon(state);
  assert.deepEqual(
    FOOTWORK_PICTURES.filter((p) => !art.ready(p)),
    [],
  );
  assert.equal(paths.filter((p) => pages.has(p)).length, 11);
  assert.equal(high(), 3);
  const issued = paths.length;
  await art.prepareCommon(state);
  assert.equal(paths.length, issued);
  art.dispose();
  assert.equal(files.cpuBytesOf('image'), 0);
});
