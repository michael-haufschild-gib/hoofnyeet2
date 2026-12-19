import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { FakeRenderHost } from '../../../../packages/testkit/src/index';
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

async function house(t: TestContext) {
  shaderCanvas(t);
  const art = theatre(t);
  await art.prepareCommon();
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
  const hero = find('winged horseshoe');
  t.after(() => {
    stage.dispose();
    host.dispose();
    host.stage.destroy({ children: true });
    assert.equal(paper.destroyed, true);
    assert.equal(hero.destroyed, true);
  });
  return { stage, hero, paper, find };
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
