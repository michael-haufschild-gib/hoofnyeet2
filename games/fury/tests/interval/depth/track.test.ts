import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import {
  bitmapTexture,
  unownedPass,
} from '../../../../../packages/render/src/index';
import { FakeBitmap } from '../../../../../packages/testkit/src/index';
import { standardRoute } from '../../../src/sim/content/realms';
import { venueAt } from '../../../src/sim/content/venues';
import { Ground, type GroundHost } from '../../../src/view/arena/ground';
import { terrainGraphic } from '../../../src/view/arena/terrain';
import { BeltGravity } from '../../../src/view/controls/gravity';
import { DISTANT_BACKDROP } from '../../../src/view/shaders/backdrop';
import { bossBout } from '../../combat/late-cast';
import { knockoutScreen, knockoutStage } from '../knockout';
import { isPaintedSprite } from '../../support/theatre';

async function track(t: TestContext) {
  const { stage, host } = await knockoutStage(t, true);
  const depth = unownedPass(DISTANT_BACKDROP);
  stage.focusBackground(depth.filter);
  const field = stage.back.parent?.filterArea;
  if (!field) assert.fail('Missing distant pass');
  const sheet = bitmapTexture(new FakeBitmap(1536, 540), 'road');
  const printer = {
    scope: () => ({
      child: () => ({ target: () => sheet, dispose() {} }),
    }),
  } as unknown as GroundHost;
  const ground = new Ground(printer, { common: () => sheet });
  stage.terrain.addChild(ground.view);
  ground.setRealm('hearse', 13);
  t.after(() => {
    ground.dispose();
    sheet.destroy(true);
    depth.dispose();
  });
  const frame = (dt = 0, scroll = 0) => {
    ground.update(stage.layout.span + 64, scroll, dt);
    stage.frame(dt, scroll);
    return field.height;
  };
  function resize(width: number, height: number) {
    host.renderer.screen = knockoutScreen(width, height);
    stage.resize(host.renderer.screen);
  }
  return { stage, field, ground, frame, host, resize };
}

void test('the distant pass cuts only behind a mounted opaque track and reopens for a hidden track or a resize', async (t) => {
  const { stage, field, ground, frame, resize } = await track(t);
  stage.frame(0, 0);
  assert.equal(field.height, 398);
  assert.equal(frame(), 346);
  ground.view.visible = false;
  assert.equal(frame(), 398);
  ground.view.visible = true;
  stage.terrain.alpha = 0.9;
  assert.equal(frame(), 398);
  stage.terrain.alpha = 1;
  assert.equal(frame(), 346);
  resize(390, 844);
  assert.equal(field.height, 591);
  assert.equal(frame(), 513);
  assert.equal(stage.back.parent?.filterArea, field);
});

void test('every venue starts the track print with an opaque rectangle covering the entire tile', () => {
  const route = standardRoute();
  for (let stop = 0; stop < 36; stop++) {
    const { id, level, title } = venueAt(route, stop);
    const tile = terrainGraphic(id, level);
    const first = tile.context.instructions[0];
    if (first?.action !== 'fill') assert.fail(title);
    assert.equal(first.data.style.alpha, 1, title);
    const base = first.data.path.instructions[0];
    assert.equal(base?.action, 'rect', title);
    assert.deepEqual(base?.data.slice(0, 4), [0, 0, 1024, 360], title);
    tile.destroy();
  }
});

void test('each render tier keeps the full playfield texture bucket across portrait and landscape rotations', async (t) => {
  const { stage, field, host, frame, resize } = await track(t);
  for (const [w, h, heights] of [
    [320, 480, [295, 302, 295, 295]],
    [390, 844, [513, 510, 510, 513]],
    [568, 320, [262, 302, 262, 262]],
    [956, 440, [359, 359, 367, 359]],
  ] as const) {
    resize(w, h);
    assert.equal(field.width, w);
    const measured = [2, 1.7, 1.4, 1].map((resolution) => {
      host.renderer.resolution = resolution;
      const height = frame();
      const bucket = (rows: number) =>
        Math.ceil(Math.log2(Math.ceil(rows * resolution)));
      assert.equal(bucket(height), bucket(stage.layout.play));
      return height;
    });
    assert.deepEqual(measured, heights);
  }
  host.renderer.resolution = 0.5;
  assert.equal(frame(), 440);
  host.renderer.resolution = 2;
  resize(320, 1800);
  assert.equal(frame(), stage.layout.play);
});

void test('a held Yolk Belt ceiling reopens the backdrop through loss, replacement and return to the track', async (t) => {
  const { stage, host, field, frame, resize } = await track(t);
  const gravity = new BeltGravity('full');
  const { s } = bossBout(28);
  resize(390, 844);
  assert.equal(frame(), 513);
  gravity.place(stage.layout, s);
  assert.equal(frame(), 591);
  host.lose();
  host.restore();
  gravity.place(stage.layout, { ...s, phase: 'dead' });
  assert.equal(frame(), 591);
  gravity.place(stage.layout, { ...s, phase: 'intro' });
  assert.equal(frame(), 513);
  host.lose();
  host.renderer = {
    background: {},
    screen: knockoutScreen(390, 844),
    resolution: 1.7,
  };
  host.recreate();
  assert.equal(stage.scene.filterArea, host.renderer.screen);
  assert.equal(field.height, 591);
  assert.equal(frame(), 510);
});

void test('the road hides rows under the portrait controls then restores the complete print for a tear, flip or rotation', async (t) => {
  const { stage, ground, frame, resize } = await track(t);
  resize(390, 844);
  frame();
  const first = ground.view.children[0];
  const last = ground.view.children[1];
  if (!isPaintedSprite(first) || !isPaintedSprite(last))
    assert.fail('A printed track needs two adjacent tiles');
  const print = first.texture;
  const widths = () => [
    print.frame.width,
    print.orig.height,
    print.source.pixelHeight,
  ];
  ground.fit(stage.layout, false);
  assert.deepEqual([print.frame.height, print.trim.height], [288, 288]);
  assert.equal(first.texture, last.texture);
  assert.deepEqual(widths(), [1536, 540, 540]);
  ground.fit(stage.layout, true);
  assert.equal(print.frame.height, 540);
  ground.fit(stage.layout, false);
  assert.equal(print.frame.height, 288);
  ground.fit({ ...stage.layout, roof: 200 }, false);
  assert.equal(print.frame.height, 540);
  resize(844, 390);
  ground.fit(stage.layout, false);
  assert.equal(print.frame.height, 540);
  assert.deepEqual(widths(), [1536, 540, 540]);
  ground.setRealm('farm', 1);
  assert.deepEqual([print.destroyed, first.texture.destroyed], [true, false]);
});

void test('wraps, hit recoil and knockout pans keep every omitted corner two pixels inside the moving road', async (t) => {
  const { stage, ground, frame, resize } = await track(t);
  for (const [w, h] of [
    [320, 480],
    [390, 844],
    [568, 320],
    [956, 440],
    [1920, 1080],
  ] as const) {
    resize(w, h);
    for (const side of [-1, 0, 1]) {
      frame(2);
      if (side) stage.closeUp(side * stage.layout.span, 0, 0);
      ground.fit(stage.layout, false);
      const cut = frame(0.15);
      stage.shake(1);
      stage.zoomPunch(1);
      for (let i = 0; i <= 48; i++) {
        assert.equal(frame(1 / 120, 1024 + (i - 24) / 4), cut);
        for (const x of [-1, w + 1]) {
          for (const y of [cut - 2, stage.layout.play + 1]) {
            const pt = ground.view.toLocal({ x, y });
            const covers = ground.view.children.some(
              (tile) =>
                tile.visible &&
                pt.x >= tile.x &&
                pt.x <= tile.x + tile.width &&
                pt.y >= tile.y &&
                isPaintedSprite(tile) &&
                pt.y <= tile.y + tile.texture.frame.height * tile.scale.y,
            );
            assert.equal(covers, true, `${w}×${h}, step ${i}, ${x},${y}`);
          }
        }
      }
    }
  }
});
