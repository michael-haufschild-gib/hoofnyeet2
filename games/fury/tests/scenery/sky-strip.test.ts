import assert from 'node:assert/strict';
import test from 'node:test';
import { SKY_INKS } from '../../src/view/arena/parallax';
import { SkyStrip } from '../../src/view/fx/sky-strip';
import { fitLayout } from '../../src/view/stage';
import { shaderCanvas } from '../support/shader-canvas';

function portrait() {
  return fitLayout({
    width: 390,
    height: 844,
    dpr: 2,
    safe: { left: 0, right: 0, top: 0, bottom: 0 },
  });
}

function box(sky: SkyStrip, sway: number, resolution: number) {
  const { x, y, scale } = sky.view;
  return [x + sway - scale.x / 2, y - scale.y / 2, scale.x, scale.y].map((v) =>
    Math.round(v * resolution),
  );
}

function setting(strip: SkyStrip, key: string) {
  const group: unknown = strip.view.shader?.resources.sky;
  if (!group || typeof group !== 'object' || !('uniforms' in group))
    assert.fail('No sky uniforms');
  const values: unknown = Reflect.get(Object(group.uniforms), key);
  if (!(values instanceof Float32Array))
    throw new Error('Missing sky vector ' + key);
  return Array.from(values);
}

void test('a drifting cloud keeps the clipped noise origin through two shakes and pixel-snapped rotation', (t) => {
  shaderCanvas(t);
  const [tint, alpha] = SKY_INKS.jurassic;
  const clouds = new SkyStrip('clouds', tint, alpha);
  const { lane, width } = portrait();
  clouds.fit(width, 0, lane);
  const target = {
    screen: { width: 390, height: 1435 / 1.7 },
    resolution: 1.7,
  };
  try {
    clouds.frame(0, 0, 0, 1, target);
    assert.deepEqual(box(clouds, 0, 1.7), [0, 0, 663, 641]);
    assert.equal(clouds.view.filters?.length ?? 0, 0);
    assert.deepEqual(
      setting(clouds, 'uInk'),
      [1, 246 / 255, 242 / 255, 0.11].map(Math.fround),
    );
    for (const sway of [7.45, -8.7]) {
      clouds.frame(-27, 100 / 120, sway, 1, target);
      assert.deepEqual(box(clouds, sway, 1.7), [0, 0, 663, 641]);
      assert.deepEqual(
        setting(clouds, 'uSheet'),
        [100 / 120, -27 - (7 * 100) / 120, 390, 641 / 1.7].map(Math.fround),
      );
    }
    clouds.fit(844, 0, 155.2);
    target.screen.width = 1435 / 1.7;
    target.screen.height = 390;
    clouds.frame(0, 1, 0, 1, target);
    assert.deepEqual(box(clouds, 0, 1.7), [0, 0, 1435, 264]);
  } finally {
    clouds.dispose();
  }
});

void test('a haze band keeps its top snapped down and bottom up, skips both fallback tiers and releases its buffers', (t) => {
  shaderCanvas(t);
  const [, , tint, alpha] = SKY_INKS.jurassic;
  const haze = new SkyStrip('haze', tint, alpha);
  const { width, lane, ground } = portrait();
  haze.fit(width, lane - (ground - lane) * 0.35, ground);
  const target = {
    screen: { width: 390, height: 1435 / 1.7 },
    resolution: 1.7,
  };
  const buffers = [...haze.view.geometry.buffers];
  for (const tier of [1, 2, 3, 0] as const) {
    haze.frame(100, 1, 7.25, tier, target);
    assert.equal(haze.view.visible, tier < 2);
    if (tier < 2) {
      assert.deepEqual(box(haze, 7.25, 1.7), [0, 572, 663, 263]);
      assert.equal(setting(haze, 'uShape')[3], tier);
      assert.equal(setting(haze, 'uSheet')[1], 100);
    }
  }
  haze.dispose();
  assert.deepEqual(
    buffers.map((b) => b.destroyed),
    [true, true, true],
  );
});
