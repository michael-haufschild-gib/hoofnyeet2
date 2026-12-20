import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { createFury } from '../../src/sim/sim';
import { FALLOUT_SHEET, SHOE_SHEET } from '../../src/view/pictures';
import { ChainReaction } from '../../src/view/specials/chain-reaction';
import { Halftime } from '../../src/view/halftime/halftime';
import { Stunts } from '../../src/view/stunts';
import type { FuryStage } from '../../src/view/stage';
import { knockoutScreen, knockoutStage } from './knockout';

async function house(t: TestContext) {
  const h = await knockoutStage(t, false);
  const hero = h.find('winged horseshoe');
  t.after(() => assert.equal(hero.destroyed, true));
  return { ...h, hero };
}

void test('camera punches and hard shakes never open the victory sky, while a final blow replaces the set until the hole closes', async (t) => {
  const { stage, hero, paper, find } = await house(t);
  stage.shake(1);
  stage.zoomPunch(0.4);
  stage.frame(0.25, 0);
  assert.deepEqual(
    [stage.scene.visible, paper.visible, hero.visible],
    [true, false, false],
  );
  assert.equal(stage.closeUp(114, -86, 0), true);
  stage.frame(0.04, 0);
  assert.deepEqual(
    [stage.scene.visible, paper.visible, hero.visible],
    [true, true, false],
  );
  stage.frame(0.32, 0);
  assert.deepEqual(
    [stage.scene.visible, paper.visible, hero.visible],
    [false, true, true],
  );
  assert.equal(find('crown').visible, false);
  assert.equal(find('lower pinion').visible, false);
  const wing = find('upper pinion');
  const tilt = wing.rotation;
  const perch = hero.y;
  stage.frame(0, 0);
  assert.deepEqual([wing.rotation, hero.y], [tilt, perch]);
  stage.frame(0.25, 0);
  assert.ok(Math.abs(wing.rotation - tilt) > 0.9);
  stage.frame(0.3, 0);
  assert.deepEqual(
    [stage.scene.visible, paper.visible, hero.visible],
    [true, true, true],
  );
  stage.frame(0.7, 0);
  assert.deepEqual(
    [stage.scene.visible, paper.visible, hero.visible],
    [true, false, false],
  );
  assert.equal(stage.labels.alpha, 1);
});

void test('the last Riverdance lands behind the losing boss on the torn sky and retires in its original time', async (t) => {
  const { stage, art, hero } = await house(t);
  const s = createFury({ seed: 742 });
  s.stop = 8;
  await art.prepareStop(s.route, s.stop);
  const stunts = new Stunts(art.common('sprites/straightLeg'));
  const half = new Halftime(stage, art, { play: () => {} });
  stage.decor.addChild(stunts.view);
  s.phase = 'boss';
  s.tape = [-1, 1, -1, 1];
  half.read(s, [{ type: 'trick', id: 'scissor', side: 1 }]);
  half.pose(s.time);
  const cats = stage.decor.getChildByLabel('three kittens');
  if (!cats) throw new Error('Missing chorus');
  s.time += 1;
  s.phase = 'clear';
  half.read(s, [{ type: 'trick', id: 'riverdance', side: 1 }]);
  stunts.riverdance(stage.layout.span);
  const legs = stunts.view.children.slice();
  stage.closeUp(114, -86, s.stop);
  stage.finishTrick(stunts.view, half.kittens);
  const frame = (age: number, dt: number) => {
    half.pose(s.time + age);
    stunts.update(dt);
    stage.frame(dt, 0);
  };
  frame(0.3, 0.3);
  assert.deepEqual([stage.scene.visible, hero.visible], [false, true]);
  assert.equal(legs.length, 8);
  assert.deepEqual(
    legs.map((leg) => leg.y >= -310),
    [true, true, true, false, false, false, false, false],
  );
  const behind = stage.world.children.slice(
    0,
    stage.world.getChildIndex(stage.actors),
  );
  assert.deepEqual(
    behind.map((leg) => legs.indexOf(leg)),
    [0, 1, 2, 3, 4, 5, 6, 7, -1],
  );
  assert.equal(behind.at(-1) === cats, true);
  assert.equal(
    cats.getChildrenByLabel('crowd surfer', true).filter((f) => f.visible)
      .length,
    3,
  );
  stage.resize(knockoutScreen(568, 320));
  frame(0.3, 0);
  assert.equal(stage.world.children.at(-3) === cats, true);
  assert.equal(
    stage.world.getChildIndex(stage.fx) >
      stage.world.getChildIndex(stage.actors),
    true,
  );
  frame(0.75, 0.45);
  assert.equal(cats.destroyed, true);
  assert.equal(legs.filter((leg) => leg.y >= -310).length, 8);
  frame(1.51, 0.76);
  assert.equal(legs.filter((leg) => leg.destroyed).length, 8);
  assert.equal(stage.world.getChildIndex(stage.actors), 0);
  stunts.scissor();
  assert.equal(stage.decor.children[0] === stunts.view, true);
  assert.equal(stunts.view.children.length, 2);
});

void test('a level 20 double knockout has one four-winged face, eight teeth and a centred verdict through rotation', async (t) => {
  const { stage, hero, find, paper } = await house(t);
  assert.equal(stage.closeUp(-114, -83, 19), true);
  assert.equal(stage.closeUp(170, -76, 19), false);
  stage.frame(0.63, 0);
  const count = (label: string) =>
    hero.children.filter((c) => c.label === label && c.visible).length;
  assert.equal(hero.x, 160);
  assert.equal(stage.world.x, 160);
  assert.equal(count('royal molar'), 8);
  assert.equal(count('upper pinion') + count('lower pinion'), 4);
  assert.equal(find('evil eye').visible, true);
  assert.equal(find('shit-eating grin').visible, true);
  assert.equal(find('crown').visible, true);
  stage.resize(knockoutScreen(568, 320));
  stage.frame(0, 0);
  assert.equal(hero.x, 284);
  assert.deepEqual([paper.width, paper.height], [568, 320]);
  stage.frame(0.46, 0);
  assert.equal(count('lower pinion'), 0);
  assert.equal(count('upper pinion'), 2);
});

void test('the verdict wings land on the lettering and keep both tips in view on narrow and asymmetric phones', async (t) => {
  const { stage, hero } = await house(t);
  stage.closeUp(120, -75, 35);
  stage.frame(1.17, 0);
  for (const [width, height, cutout] of [
    [320, 568, 0],
    [390, 844, 0],
    [568, 320, 44],
    [844, 390, 59],
  ] as const) {
    const viewport = knockoutScreen(width, height);
    viewport.safe.left = cutout;
    stage.resize(viewport);
    stage.frame(0, 0);
    const { sky } = stage.layout;
    assert.equal(hero.x, (sky.left + sky.right) / 2);
    for (const wing of hero.children.filter(
      (c) => c.label === 'upper pinion',
    )) {
      const bounds = wing.getBounds();
      assert.ok(bounds.minX >= cutout, String(bounds.minX));
      assert.ok(bounds.maxX <= width, String(bounds.maxX));
    }
  }
});

void test('a ready arena mounts both large effects synchronously once and keeps the same trophy across a knockout', async (t) => {
  const { stage, art, find } = await knockoutStage(t, false);
  const atomic = new ChainReaction(stage, art);
  assert.equal(atomic.onStage, false);
  assert.deepEqual([art.seraph(0).width, art.fallout(0).width], [288, 472]);
  const hero = find('winged horseshoe');
  assert.equal(stage.decor.getChildrenByLabel('ground zero', true).length, 1);
  assert.equal(
    stage.fight.getChildrenByLabel('winged horseshoe', true).length,
    1,
  );
  assert.equal(hero.visible, false);
  stage.closeUp(114, -86, 0);
  stage.frame(0.45, 0);
  assert.deepEqual([stage.scene.visible, hero.visible], [false, true]);
  stage.frame(1.2, 0);
  assert.equal(find('winged horseshoe'), hero);
});

void test('a trophy arriving during the last blow cannot hide the arena halfway through the knockout', async (t) => {
  const { stage, paper, art } = await knockoutStage(t, true);
  const arriving = art.load(SHOE_SHEET);
  stage.closeUp(114, -86, 0);
  await arriving;
  stage.frame(0.45, 0);
  assert.deepEqual(
    [stage.scene.visible, paper.visible, stage.labels.alpha],
    [true, false, 1],
  );
  assert.equal(stage.fight.getChildByLabel('winged horseshoe', true), null);
});

void test('an Again while both sheets download keeps the art without mounting it on the retired stage', async (t) => {
  const { stage, art } = await knockoutStage(t, true);
  const pending = Promise.all([art.load(SHOE_SHEET), art.load(FALLOUT_SHEET)]);
  stage.dispose();
  await pending;
  assert.deepEqual(
    [stage.fight.destroyed, stage.decor.destroyed],
    [true, true],
  );
  assert.deepEqual(
    [art.ready(SHOE_SHEET), art.ready(FALLOUT_SHEET)],
    [true, true],
  );
});

function camera(stage: FuryStage) {
  const { world } = stage;
  return [world.x, world.y, world.rotation, world.scale.x];
}

void test('a kick, blast and their whole chain recoil only as hard as one blast', async (t) => {
  const { stage } = await house(t);
  const { cx, ground, zoom } = stage.layout;
  stage.shake(0.8);
  stage.zoomPunch(0.05);
  stage.frame(1 / 30, 0);
  const blast = camera(stage);
  assert.ok(stage.world.x - cx > 3);
  assert.ok(stage.world.scale.x > zoom);
  stage.frame(5, 0);
  for (const amount of [0.2, 0.8, 0.8, 0.55, 0.16, 0.3]) {
    stage.shake(amount);
    stage.zoomPunch(amount === 0.8 ? 0.05 : 0.03);
  }
  stage.frame(1 / 30, 0);
  assert.deepEqual(
    camera(stage).map((v) => v.toFixed(8)),
    blast.map((v) => v.toFixed(8)),
  );
  const impact = camera(stage);
  stage.frame(0, 0);
  assert.deepEqual(camera(stage), impact);
  for (let i = 0; i < 6; i++) {
    stage.shake(0.16);
    stage.frame(1 / 30, 0);
  }
  assert.deepEqual(camera(stage).slice(0, 3), [cx, ground, 0]);
});

void test('weak hits every frame leave the HUD still and a heavy slam can break through them at 30 Hz', async (t) => {
  const { stage, paper } = await house(t);
  const { world, layout, scene, screen } = stage;
  const travel = () => Math.hypot(world.x - layout.cx, world.y - layout.ground);
  for (let frame = 0; frame < 60; frame++) {
    stage.shake(0.16);
    stage.shake(0.1);
    stage.frame(1 / 30, 0);
    assert.ok(travel() < 0.7);
    assert.deepEqual(
      [world.scale.x, world.scale.y],
      [layout.zoom, layout.zoom],
    );
    assert.deepEqual(
      [screen.x, screen.y, world.alpha, scene.alpha, world.tint],
      [0, 0, 1, 1, 0xffffff],
    );
    assert.equal(paper.visible, false);
  }
  stage.shake(1);
  stage.frame(1 / 30, 0);
  assert.ok(travel() > 5 && travel() < 8);
  stage.frame(0.2, 0);
  assert.deepEqual(camera(stage), [layout.cx, layout.ground, 0, layout.zoom]);
});

void test('a portrait meat press sends the shoe above the jaws until the two faces meet then lands the original verdict', async (t) => {
  const { stage, hero, find } = await house(t);
  for (const side of [-1, 1] as const) {
    stage.closeUp(0, -148, 36, side);
    stage.frame(54 / 120, 0);
    for (const [w, h] of [
      [320, 568],
      [390, 844],
      [768, 1024],
    ] as const) {
      stage.resize(knockoutScreen(w, h));
      stage.frame(0, 0);
      const face = find('golden shoe').getBounds();
      const jaw = stage.world.toGlobal({ x: 0, y: -148 });
      assert.ok((jaw.x - hero.x) * side > w * 0.17);
      assert.ok(face.top > stage.layout.board.numbersY);
      assert.ok(face.bottom < jaw.y - 0.17 * w);
      assert.ok(face.left > 0 && face.right < w);
    }
    stage.resize(knockoutScreen(568, 320));
    stage.frame(0, 0);
    assert.equal(hero.x, 284);
    stage.resize(knockoutScreen(320, 568));
    stage.frame(0.72, 0);
    const { sky } = stage.layout;
    assert.equal(hero.x, (sky.left + sky.right) / 2);
    assert.equal(hero.y, (sky.top + sky.bottom) / 2);
    assert.equal(find('lower pinion').visible, false);
  }
  stage.closeUp(-100, -100, 37);
  stage.frame(54 / 120, 0);
  assert.equal(hero.x, 160);
});
