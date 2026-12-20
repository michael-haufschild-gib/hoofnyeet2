import assert from 'node:assert/strict';
import test from 'node:test';
import { standardRoute } from '../../src/sim/content/realms';
import { venueAt } from '../../src/sim/content/venues';
import { knockoutScreen, knockoutStage } from '../interval/knockout';

void test('both climate chimneys catch the split globe above the knockout paper and leave with the painting', async (t) => {
  const { stage, paper, art } = await knockoutStage(t, false);
  const route = standardRoute();
  await art.prepareStop(route, 25);
  stage.scenery.show(venueAt(route, 25), true);
  stage.frame(0.5, 0);
  const painting = stage.scenery.live;
  const works = painting?.works;
  if (!painting || !works) throw new Error('Missing plant');
  const order = painting.view.getChildIndex(works.view);
  assert.equal(stage.closeUp(118, -83, 25), true);
  stage.frame(0.26, 0);
  assert.equal(stage.scene.visible, false);
  assert.equal(paper.visible, true);
  assert.equal(works.view.parent === stage.fight, true);
  const behind = stage.fight.getChildIndex(works.view);
  assert.ok(behind > stage.fight.getChildIndex(paper));
  assert.ok(behind < stage.fight.getChildIndex(stage.world));
  for (const [width, height] of [
    [320, 568],
    [568, 320],
    [390, 844],
  ] as const) {
    stage.resize(knockoutScreen(width, height));
    stage.frame(0, 0);
    for (const stack of [works.left, works.right]) {
      const rim = stack.mouth.getGlobalPosition();
      assert.ok(rim.x > 0 && rim.x < width);
      assert.ok(rim.y > 0 && rim.y < stage.layout.play);
    }
    assert.equal(stage.fight.getChildIndex(works.view), behind);
  }
  stage.frame(0.21, 0);
  works.erupt();
  stage.frame(0.13, 0);
  assert.equal(works.view.parent === stage.fight, true);
  assert.equal(stage.scene.visible, false);
  stage.frame(0.66, 0);
  assert.equal(paper.visible, false);
  assert.equal(painting.view.getChildIndex(works.view), order);
  await art.prepareStop(route, 26);
  stage.scenery.show(venueAt(route, 26), false);
  stage.frame(2, 0);
  assert.equal(works.view.destroyed, true);
  assert.equal(stage.fight.getChildrenByLabel('smog works', true).length, 0);
});
