import { bookScenery } from '../../src/view/scenery/booking';
import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { KNOCKOUT_CUES } from '../../src/content/finish';
import { standardRoute } from '../../src/sim/content/realms';
import { venueAt } from '../../src/sim/content/venues';
import { Flyby } from '../../src/view/arena/flyby';
import { Litter } from '../../src/view/arena/litter';
import { Milepost } from '../../src/view/arena/milepost';
import { SafetySign } from '../../src/view/arena/sign';
import { BANNER_PILOT } from '../../src/view/players/program';
import { ClimateWorks } from '../../src/view/scenery/climate/factory';
import { fitLayout } from '../../src/view/stage';
import { findPerformer } from '../headliners/rehearsal';
import { letteringCanvas, posterLines } from '../support/lettering';
import { isPaintedSprite, theatre } from '../support/theatre';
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

void test('a short phone keeps one clear flag through the paper handoff and reuses a capped eruption across tiers', async (t) => {
  const { stage, painting, works } = await mill(t);
  const screen = knockoutScreen(568, 320);
  screen.safe = { top: 0, left: 32, right: 32, bottom: 21 };
  stage.resize(screen);
  const offset = findPerformer(works.view, 'carbon offset');
  const flag = findPerformer(offset, 'greenwashing');
  const plumes = [works.left, works.right].flatMap((stack) =>
    stack.view.getChildrenByLabel('soot', true),
  );
  const pieces = () => [
    ...offset.getChildrenByLabel('soot', true),
    ...offset.getChildrenByLabel('chain link', true),
  ];
  const spray = pieces();
  assert.equal(spray.length, 12);
  assert.equal(offset.visible, false);
  for (const tier of [0, 1, 2, 3] as const) {
    painting.place(0, 0.5, tier);
    assert.equal(plumes.filter((p) => p.visible).length, tier < 2 ? 10 : 6);
  }
  stage.closeUp(-118, -83, 25);
  stage.frame(KNOCKOUT_CUES.breakup, 0);
  works.erupt();
  stage.frame(0.1, 0);
  assert.equal(works.view.parent === stage.fight, true);
  assert.equal(offset.visible, true);
  for (const tier of [3, 2, 1, 0] as const) {
    painting.place(0, 0.5 + stage.closingAge, tier);
    assert.equal(spray.filter((p) => p.visible).length, tier < 2 ? 12 : 8);
  }
  stage.frame(0.43, 0);
  works.erupt();
  const cloth = flag.getChildAt(0);
  for (let frame = 0; frame < 60; frame++) {
    stage.frame(1 / 30, 0);
    assert.equal(flag.visible, true);
    assert.equal(flag.scale.x, 1);
    const b = cloth.getBounds();
    assert.ok(b.minY > stage.layout.sky.bout.bottom);
    assert.ok(b.maxY < stage.layout.lane);
    assert.ok(b.minX > screen.safe.left);
    assert.ok(b.maxX < screen.width - screen.safe.right);
  }
  assert.equal(works.view.parent === painting.view, true);
  const flags = works.view.getChildrenByLabel('greenwashing', true);
  assert.equal(flags.length, 1);
  assert.equal(flags[0] === flag, true);
  const kept = pieces();
  assert.equal(kept.length, spray.length);
  assert.equal(
    kept.every((p, i) => p === spray[i]),
    true,
  );
  assert.equal([...plumes, ...spray].filter((p) => p.visible).length, 0);
});

function roadside(t: TestContext) {
  letteringCanvas(t);
  const works = new ClimateWorks(theatre(t));
  const road = new Litter().view;
  const post = new Milepost();
  const safety = new SafetySign();
  road.addChild(post.view);
  t.after(() => {
    for (const part of [works.view, safety.view, road])
      part.destroy({ children: true, context: true });
  });
  const banner = findPerformer(works.view, 'greenwashing');
  const hub = findPerformer(works.view, 'hub');
  const verdict = post.view.getChildAt(1);
  const record = safety.view.getChildAt(1);
  works.erupt();
  function fit(w: number, h: number, inset: number, top: number) {
    const safe = { left: inset, right: inset, top, bottom: inset ? 21 : 0 };
    const layout = fitLayout({ width: w, height: h, safe, dpr: 2 });
    road.scale.set(layout.zoom);
    road.position.set(layout.cx, layout.ground);
    works.fit(w, layout.ground, layout.lane);
    post.raise('Shellac Falls', 577, 400);
    post.update(0.22, 0, layout);
    return layout;
  }
  return { fit, works, safety, post, banner, record, hub, verdict };
}

void test('the windmill hub and entire carbon pledge fit between the live roadside signs after a phone turn', (t) => {
  const { fit, works, safety, post, banner, record, hub, verdict } =
    roadside(t);
  for (const [w, h, inset = 0, top = 0] of [
    [320, 568],
    [568, 320],
    [390, 844],
    [320, 480],
    [768, 1024],
    [568, 320, 32],
    [480, 270, 44, 20],
    [568, 320],
  ] as const) {
    const layout = fit(w, h, inset, top);
    for (let i = 0; i < 60; i++) {
      const time = 1 + i / 30;
      works.frame(0, time, 0, 3);
      safety.update(time, 0, layout);
      post.update(1 / 30, 0, layout);
      const box = banner.getBounds();
      const left = record.getBounds().maxX;
      const right = verdict.getBounds().minX;
      assert.ok(box.maxX < right, w + ': ' + box.maxX + ' vs ' + right);
      assert.ok(box.minX > left && hub.getGlobalPosition().x > left);
      assert.ok(box.maxY < layout.lane);
      if (layout.board.shallow) {
        assert.ok(box.minY > layout.board.top);
        assert.ok(box.maxY < layout.sky.verdict.top);
      } else assert.ok(box.minY > layout.sky.bout.bottom);
    }
    const [line] = posterLines(banner.children);
    assert.equal(line?.text.replace('\n', ' '), 'CARBON NEUTRAL');
    assert.equal(findPerformer(works.view, 'greenwashing') === banner, true);
  }
});

void test('the replacement turbine leaves both a grounded pelican and a flight beyond the glass alone', async (t) => {
  letteringCanvas(t);
  const art = theatre(t);
  await Promise.all([art.prepareCommon(), art.load(BANNER_PILOT)]);
  const layout = fitLayout(knockoutScreen(568, 320));
  const sky = new Litter().view;
  t.after(() => sky.destroy({ children: true, context: true }));
  for (const flying of [false, true]) {
    const flyby = new Flyby(art, () => 0.74);
    const works = new ClimateWorks(art);
    sky.addChild(works.view, flyby.view);
    works.fit(layout.width, layout.ground, layout.lane);
    flyby.update(6.99, 6.99, layout);
    if (flying) {
      flyby.update(0.02, 7.01, layout);
      assert.ok(flyby.view.getBounds().maxX < 0);
    }
    assert.equal(flyby.view.visible, flying);
    works.erupt(flyby);
    assert.equal(flyby.view.getChildrenByLabel('spooled ad', true).length, 0);
  }
});
