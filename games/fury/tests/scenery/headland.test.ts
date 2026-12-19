import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Litter } from '../../src/view/arena/litter';
import { bitmapTexture } from '../../../../packages/render/src/index';
import { FakeBitmap } from '../../../../packages/testkit/src/index';
import { ReturnVenue } from '../../src/view/scenery/venues/venues';

void test('the short view borrows the far shore once and preserves the print across a dissolve', (t) => {
  const plate = bitmapTexture(new FakeBitmap(684, 456), 'coastal scenery');
  t.after(() => plate.destroy(true));
  for (const id of [16, 27]) {
    const front = new Litter().view;
    const stage = new ReturnVenue(id, plate);
    front.addChild(stage.view);
    stage.headland?.fit(front, 0.66);
    assert.equal(front.children.length, 1);
    stage.headland?.fit(front, 1.15);
    stage.frame(0.3, 3, 0.71, 0.6);
    const handoff = front.getChildByLabel('far-shore');
    if (!handoff) throw new Error('Missing far shore');
    assert.equal(handoff.visible, true);
    assert.equal(handoff.scale.x, 0.5);
    assert.equal(stage.view.visible, false);
    assert.equal(handoff.children.length, id === 16 ? 1 : 5);
    stage.headland?.fit(front, 0.75);
    assert.equal(handoff.visible, false);
    stage.headland?.fit(front, 1.17);
    assert.equal(front.getChildByLabel('far-shore'), handoff);
    assert.equal(handoff.visible, true);
    front.destroy({ children: true });
    assert.equal(handoff.destroyed, true);
    assert.equal(plate.destroyed, false);
  }
});

void test('the neighbouring print suppresses the second masked toe while covered and catches up after a resize', (t) => {
  const plate = bitmapTexture(new FakeBitmap(1368, 912), 'icy panorama');
  const front = new Litter().view;
  t.after(() => {
    front.destroy({ children: true });
    plate.destroy(true);
  });
  const stage = new ReturnVenue(16, plate, plate);
  front.addChild(stage.view);
  front.scale.x = -1;
  stage.headland?.fit(front, 1.08);
  stage.frame(2, 3, 0.691, 0);
  assert.equal(stage.view.visible, false);
  assert.equal(front.children.length, 1);
  stage.wreck(2);
  stage.kick(2.46, 1);
  stage.headland?.fit(front, 0.77);
  stage.frame(2.65, 3, 0.691, 0);
  assert.equal(stage.view.visible, true);
  assert.equal(stage.view.alpha, 1);
});
