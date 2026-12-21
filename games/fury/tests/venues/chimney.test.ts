import { bookScenery } from '../../src/view/scenery/booking';
import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { KNOCKOUT_CUES } from '../../src/content/finish';
import { standardRoute } from '../../src/sim/content/realms';
import { venueAt } from '../../src/sim/content/venues';
import { findPerformer } from '../headliners/rehearsal';
import { isPaintedSprite } from '../support/theatre';
import { knockoutScreen, knockoutStage } from '../interval/knockout';

async function mill(t: TestContext) {
  const { stage, paper, art } = await knockoutStage(t, false);
  const route = standardRoute();
  await Promise.all([
    bookScenery(venueAt(route, 25).level),
    art.prepareStop(route, 25),
  ]);
  stage.scenery.show(venueAt(route, 25), true);
  stage.frame(0.5, 0);
  const painting = stage.scenery.live;
  const works = painting?.works;
  if (!painting || !works) throw new Error('Missing plant');
  return { stage, paper, art, route, painting, works };
}

void test('both climate chimneys catch the split globe above the knockout paper and leave with the painting', async (t) => {
  const { stage, paper, art, route, painting, works } = await mill(t);
  const sockets = [works.left, works.right].map(({ view }) =>
    findPerformer(view, 'paper socket'),
  );
  assert.deepEqual(
    sockets.map((node) => node.visible),
    [false, false],
  );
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
      const hole = findPerformer(stack.view, 'paper socket');
      assert.equal(hole.visible, true);
      const seat = hole.getBounds();
      assert.ok(seat.minX > 0 && seat.maxX < width);
      assert.ok(seat.maxY < stage.layout.lane);
      assert.ok(seat.maxX < width * 0.4 || seat.minX > width * 0.6);
      const coil = findPerformer(hole, 'catch spring');
      if (!isPaintedSprite(coil)) throw new Error('Missing catch spring');
      assert.equal(coil.texture === art.cutout('workshop', 2), true);
      const grate = findPerformer(stack.view, 'drain').getBounds();
      assert.ok(coil.getBounds().minY < grate.maxY);
      assert.ok(coil.getBounds().maxY > grate.maxY + 5);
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
  assert.deepEqual(
    sockets.map((node) => node.visible),
    [false, false],
  );
  assert.equal(painting.view.getChildIndex(works.view), order);
  await art.prepareStop(route, 26);
  stage.scenery.show(venueAt(route, 26), false);
  stage.frame(2, 0);
  assert.equal(works.view.destroyed, true);
  assert.deepEqual(
    sockets.map((node) => node.destroyed),
    [true, true],
  );
  assert.equal(stage.fight.getChildrenByLabel('smog works', true).length, 0);
});

void test('the planet flattens both springs on contact and kicks the crews back up from fixed holes', async (t) => {
  const { stage, works } = await mill(t);
  const boilers = [works.left.view, works.right.view];
  const parts = (label: string) =>
    boilers.map((view) => findPerformer(view, label).getGlobalPosition().y);
  const resting = parts('drain');
  stage.closeUp(-118, -83, 25);
  stage.frame(0.25, 0);
  const [opening] = parts('drain');
  if (!opening) throw new Error('Missing grate');
  const fixed = parts('paper socket');
  stage.frame(KNOCKOUT_CUES.breakup - stage.closingAge, 0);
  const crushed = parts('drain');
  for (const y of crushed) assert.ok(y > opening + 9);
  stage.frame(0, 0);
  assert.deepEqual(parts('drain'), crushed);
  works.erupt();
  stage.frame(0.1, 0);
  for (const y of parts('drain')) assert.ok(y < opening - 2);
  assert.deepEqual(parts('paper socket'), fixed);
  stage.frame(0.66, 0);
  assert.deepEqual(parts('drain'), resting);
});
