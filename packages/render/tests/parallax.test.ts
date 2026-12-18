import assert from 'node:assert/strict';
import test from 'node:test';
import { signal, type Tier } from '../../core/src/index.ts';
import { Container, Sprite, Texture, TilingSprite } from 'pixi.js';
import {
  definePass,
  ParallaxBackdrop,
  type ParallaxLayer,
} from '../src/index.ts';
import { countDraws, frames, openHost, type Rig } from './support/host.ts';

/** A haze painted by a pass: full at tiers 0-1, cheap at 2, off at 3; uTint shows a pass may carry more uniforms. */
const HAZE = definePass({
  id: 'haze',
  essential: false,
  glsl: `uniform float uTime;
uniform float uScroll;
uniform vec4 uTint;
void main() {
  float wave = 0.5 + 0.5 * sin(vUnit.x * 6.0 + uScroll * 0.01 + uTime);
  finalColor = vec4(uTint.rgb * wave, uTint.a);
}
`,
  uniforms: {
    uTime: { value: 0, type: 'f32' },
    uScroll: { value: 0, type: 'f32' },
    uTint: { value: new Float32Array([1, 1, 1, 0.2]), type: 'vec4<f32>' },
  },
  mode: (tier) => (tier < 2 ? 'full' : tier === 2 ? 'cheap' : 'off'),
});

/** A host whose stands pictures (1024 × 512 each) are resident. */
async function stands(): Promise<Rig> {
  const rig = await openHost();
  await rig.host.uploads.group('stands', { loader: true });
  return rig;
}

/** A backdrop of `layers` on the rig's level scope, 800 × 450 px. */
function backdrop(
  rig: Rig,
  layers: readonly ParallaxLayer[],
  quality = rig.host.quality,
): ParallaxBackdrop {
  return new ParallaxBackdrop(rig.host.scope('level'), {
    layers,
    quality,
    width: 800,
    height: 450,
  });
}

/** Strip `i` of `b` as the tiling sprite of a picture strip. */
function tiles(b: ParallaxBackdrop, i: number): TilingSprite {
  const child = b.view.children[i];
  assert.ok(child instanceof TilingSprite);
  return child;
}

/** `n` rounded to 1e-9, for sines that land a hair off a whole number. */
function round(n: number): number {
  return Math.round(n * 1e9) / 1e9;
}

void test('a picture strip moves by its depth times the scroll, wrapped to one tile: a half-height fence at depth 0.5 scrolled 200 px left shows its tiles at 350 px', async () => {
  const rig = await stands();
  const b = backdrop(rig, [
    { fill: rig.host.scope('level').texture('crowd'), depth: 0 },
    {
      fill: rig.host.scope('level').texture('fence'),
      depth: 0.5,
      height: 0.5,
    },
  ]);
  b.frame(-200, 0);
  const crowd = tiles(b, 0);
  const fence = tiles(b, 1);
  assert.deepEqual(
    [crowd.tilePosition.x, crowd.tileScale.x, crowd.width, crowd.height],
    [0, 450 / 512, 800, 450],
  );
  assert.deepEqual(
    [fence.tilePosition.x, fence.tileScale.x, fence.y, fence.height],
    [350, 225 / 512, 225, 225],
  );
  b.frame(-1000, 0);
  assert.equal(fence.tilePosition.x, 400);
  rig.host.dispose();
});

void test('drift and sway follow the frame time alone: at 2 s a strip drifting 10 px/s with an 8 s sway of 4 px across and 6 px down sits at the same place whatever frames came before', async () => {
  const rig = await stands();
  const layer: ParallaxLayer = {
    fill: rig.host.scope('level').texture('fence'),
    depth: 1,
    height: 0.5,
    bottom: 0.8,
    drift: 10,
    sway: { x: 4, y: 6, period: 8 },
  };
  const fresh = backdrop(rig, [layer]);
  const busy = backdrop(rig, [layer]);
  for (let t = 0; t < 7; t += 0.37) busy.frame(-t * 90, t);
  fresh.frame(0, 2);
  busy.frame(0, 2);
  for (const b of [fresh, busy])
    assert.deepEqual(
      [round(tiles(b, 0).tilePosition.x), round(tiles(b, 0).y)],
      [450 - 20 + 4, 360 - 225],
    );
  fresh.frame(0, 4);
  assert.deepEqual(
    [round(tiles(fresh, 0).tilePosition.x), round(tiles(fresh, 0).y)],
    [450 - 40, 360 - 225 - 6],
  );
  rig.host.dispose();
});

void test('a strip past its lastTier hides: at tier 2 the flag with lastTier 1 is hidden while the crowd, drawn at every tier, stays', async () => {
  const rig = await stands();
  const quality = signal<Tier>(0);
  const b = backdrop(
    rig,
    [
      { fill: rig.host.scope('level').texture('crowd'), depth: 0.2 },
      {
        fill: rig.host.scope('level').texture('flag'),
        depth: 0.6,
        lastTier: 1,
      },
    ],
    quality,
  );
  b.frame(0, 0);
  const shown = () => [tiles(b, 0).visible, tiles(b, 1).visible];
  assert.deepEqual(shown(), [true, true]);
  quality.set(2);
  b.frame(0, 0);
  assert.deepEqual(shown(), [true, false]);
  quality.set(1);
  b.frame(0, 0);
  assert.deepEqual(shown(), [true, true]);
  rig.host.dispose();
});

void test('a picture strip hides while its picture is a placeholder and shows once its group is resident', async () => {
  const rig = await openHost();
  const crowd = rig.host.scope('level').texture('crowd');
  const b = backdrop(rig, [{ fill: crowd, depth: 0.3 }]);
  b.frame(0, 0);
  assert.equal(crowd.source, Texture.EMPTY.source);
  assert.equal(tiles(b, 0).visible, false);
  await rig.host.uploads.group('stands', { loader: true });
  b.frame(0, 0);
  assert.equal(tiles(b, 0).visible, true);
  rig.host.dispose();
});

void test("a pass strip gets the frame's time and its own scroll as uTime and uScroll, draws through the pass's filter, and hides once the governor turns the pass off at tier 3", async () => {
  const rig = await stands();
  const haze = rig.host.passes.use(HAZE, rig.host.scope('level'));
  const b = backdrop(rig, [
    { fill: haze, depth: 0.25, height: 0.6, drift: 20 },
  ]);
  rig.host.stage.addChild(b.view);
  b.frame(-400, 1.5);
  const sprite = b.view.children[0];
  assert.ok(sprite instanceof Sprite);
  assert.deepEqual(
    [haze.uniforms.uTime, haze.uniforms.uScroll, sprite.visible],
    [1.5, -100 - 30, true],
  );
  assert.deepEqual(
    [sprite.filters, sprite.width, sprite.height, sprite.y],
    [[haze.filter], 800, 270, 180],
  );
  const draws = countDraws(rig);
  rig.host.render();
  assert.equal(draws(), 1);
  let ms = 0;
  while (rig.host.quality.get() < 3) ms = frames(rig.host, ms, 0.5, true);
  b.frame(-400, 1.5);
  assert.deepEqual([haze.mode, sprite.visible], ['off', false]);
  rig.host.dispose();
});

void test('the scope that owns a backdrop destroys its sprites at its end, takes it off its layer, and leaves the pictures it drew', async () => {
  const rig = await stands();
  const fence = rig.host.scope('level').texture('fence');
  const layer = new Container();
  const b = backdrop(rig, [{ fill: fence, depth: 0.5 }]);
  layer.addChild(b.view);
  assert.deepEqual(rig.host.live('level'), ['page/game/run/level:parallax']);
  rig.host.scope('level').dispose();
  assert.deepEqual(
    [b.view.destroyed, layer.children.length, fence.destroyed],
    [true, 0, false],
  );
  assert.deepEqual(rig.host.live('level'), []);
  rig.host.dispose();
});

void test('a backdrop refuses a layer height of 0 and a sway period of 0 with [AGENT FIX] errors', async () => {
  const rig = await stands();
  const fill = rig.host.scope('level').texture('crowd');
  assert.throws(
    () => backdrop(rig, [{ fill, depth: 0, height: 0 }]),
    /\[AGENT FIX\]: a parallax layer's height is a share of the view above 0, not 0/,
  );
  assert.throws(
    () => backdrop(rig, [{ fill, depth: 0, sway: { x: 1, y: 1, period: 0 } }]),
    /\[AGENT FIX\]: a parallax sway's period is seconds above 0, not 0/,
  );
  rig.host.dispose();
});
