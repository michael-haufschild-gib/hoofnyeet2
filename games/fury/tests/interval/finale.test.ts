import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { FakeRenderHost } from '../../../../packages/testkit/src/index';
import { createFury } from '../../src/sim/sim';
import { FALLOUT_SHEET, SHOE_SHEET } from '../../src/view/pictures';
import { ChainReaction } from '../../src/view/specials/chain-reaction';
import { Litter } from '../../src/view/arena/litter';
import { FuryStage, type StageHost } from '../../src/view/stage';
import { shaderCanvas } from '../support/shader-canvas';
import { theatre } from '../support/theatre';

function screen(width: number, height: number) {
  return {
    width,
    height,
    dpr: 2,
    safe: { left: 0, top: 0, bottom: 0, right: 0 },
  };
}

async function build(t: TestContext, cold: boolean) {
  shaderCanvas(t);
  const art = theatre(t);
  await art.prepareCommon(cold ? createFury({ seed: 11 }) : undefined);
  const host = Object.assign(new FakeRenderHost(), {
    stage: new Litter().view,
    renderer: { background: {}, screen: null },
  });
  const stage = new FuryStage(
    host as unknown as StageHost,
    screen(320, 568),
    art,
  );
  const find = (name: string) => {
    const found = stage.fight.getChildByLabel(name, true);
    if (!found) throw new Error('No ' + name);
    return found;
  };
  const paper = find('torn-sky');
  t.after(() => {
    if (!stage.fight.destroyed) stage.dispose();
    host.dispose();
    host.stage.destroy({ children: true });
    assert.equal(paper.destroyed, true);
  });
  return { stage, paper, find, art };
}

async function house(t: TestContext) {
  const h = await build(t, false);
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
  stage.resize(screen(568, 320));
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
    const viewport = screen(width, height);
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

void test('the cold arena stages its two large effects once in the approach and lands a synchronous knockout', async (t) => {
  const { stage, art, find } = await build(t, true);
  const atomic = new ChainReaction(stage, art);
  assert.deepEqual(
    [art.ready(SHOE_SHEET), art.ready(FALLOUT_SHEET)],
    [false, false],
  );
  assert.equal(stage.fight.getChildByLabel('winged horseshoe', true), null);
  assert.equal(stage.decor.getChildByLabel('ground zero', true), null);
  const warm = () =>
    Promise.all([stage.prepareFinale(art), atomic.prepare(art)]);
  await Promise.all([warm(), warm()]);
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
  await warm();
  assert.equal(find('winged horseshoe'), hero);
});

void test('a trophy arriving during the last blow cannot hide the arena halfway through the knockout', async (t) => {
  const { stage, paper, art } = await build(t, true);
  const arriving = stage.prepareFinale(art);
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
  const { stage, art } = await build(t, true);
  const atomic = new ChainReaction(stage, art);
  const pending = Promise.all([stage.prepareFinale(art), atomic.prepare(art)]);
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
