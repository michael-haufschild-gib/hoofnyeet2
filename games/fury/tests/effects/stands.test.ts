import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { bitmapTexture } from '../../../../packages/render/src/index';
import { FakeBitmap } from '../../../../packages/testkit/src/index';
import type { ActorId } from '../../src/sim/content/roster';
import { Crowd } from '../../src/view/arena/crowd';
import { FuryArt } from '../../src/view/art';

function field(t: TestContext) {
  const art = new FuryArt();
  const wool = bitmapTexture(new FakeBitmap(128, 128), 'wool');
  const icing = bitmapTexture(new FakeBitmap(140, 128), 'icing');
  const empty = art.get('/not-loaded.webp');
  t.mock.method(art, 'actor', (id: ActorId) => {
    if (id === 'sheep') return wool;
    if (id === 'donut') return icing;
    return empty;
  });
  const crowd = new Crowd(art);
  crowd.setRealm('farm');
  t.after(() => {
    crowd.view.destroy({ children: true, context: true });
    wool.destroy(true);
    icing.destroy(true);
    art.dispose();
  });
  return { crowd, wool, icing };
}

function showing(crowd: Crowd, image: ReturnType<FuryArt['actor']>) {
  return crowd.view.children
    .flatMap((row) => row.children)
    .filter((child) => 'texture' in child && child.texture === image);
}

void test('a smaller stand changing worlds releases the old crowd including a flying sheep and a hidden seat', (t) => {
  const { crowd, wool, icing } = field(t);
  const frame = { time: 1, dt: 0, half: 180, scroll: 599.04, phase: 0 };
  crowd.update(frame);
  const row = showing(crowd, wool);
  const fallen = row.find((fan) => Math.abs(fan.x) < 1);
  const edge = row.at(-1);
  if (!fallen || !edge) throw new Error('Missing sheep at middle or edge');
  assert.equal(edge.visible, true);
  assert.equal(crowd.knock(0, 1), true);
  crowd.update({ ...frame, half: 85 });
  const fans = showing(crowd, wool);
  assert.equal(edge.visible, false);
  assert.equal(
    fans.some((fan) => fan.parent !== fallen.parent),
    true,
  );
  crowd.setRealm('candy');
  assert.equal(showing(crowd, wool).length, 0);
  assert.equal(crowd.knock(0, -1), false);
  crowd.update({ ...frame, half: 85 });
  assert.equal(showing(crowd, icing).filter((fan) => fan.visible).length, 1);
});
