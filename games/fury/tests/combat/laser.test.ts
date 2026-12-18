import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { Litter } from '../../src/view/arena/litter';
import { FuryArt } from '../../src/view/art';
import { Laser } from '../../src/view/supers/laser';
import type { Theatre } from '../../src/view/supers/weapon';
import { shaderCanvas } from '../support/shader-canvas';

type Picture = ReturnType<FuryArt['get']>;

function bounds(picture: Picture | undefined) {
  if (!picture) return [];
  const { x, y, width, height } = picture.frame;
  return [x, y, width, height];
}

function sheet(t: TestContext) {
  t.mock.method(globalThis, 'fetch', async () => new Response('sheet'));
  const decoder = Object.getOwnPropertyDescriptor(
    globalThis,
    'createImageBitmap',
  );
  Object.defineProperty(globalThis, 'createImageBitmap', {
    configurable: true,
    value: async () => ({ width: 768, height: 512, close: () => {} }),
  });
  t.after(() => {
    if (decoder)
      Object.defineProperty(globalThis, 'createImageBitmap', decoder);
    else Reflect.deleteProperty(globalThis, 'createImageBitmap');
  });
}

void test('the laser reuses both halves of a sheet actor until the run releases the picture', async (t) => {
  shaderCanvas(t);
  sheet(t);
  const art = new FuryArt();
  const path = '/arcade/odd.webp';
  await art.load(path);
  const actor = art.frame(path, 375, 32, 192, 191);
  const floor = new Litter();
  const fx = new Litter();
  const upper: Picture[] = [];
  const lower: Picture[] = [];
  const quiet = () => {};
  const beam = new Laser(
    {
      art,
      stage: {
        floor: floor.view,
        actors: fx.view,
        layout: { span: 290, ground: 455, zoom: 0.7 },
      },
      cues: { play: quiet },
      roll: () => 0.2,
      gore: {
        corpse: ({ texture }: { texture: Picture }) => upper.push(texture),
        spray: quiet,
        stain: quiet,
      },
      arena: {
        leave: (texture: Picture) => {
          lower.push(texture);
          return floor.drop(texture, 0, 94, 48);
        },
        crowd: { splash: quiet },
      },
    } as unknown as Theatre,
    1,
  );
  assert.deepEqual(
    fx.view.children.map((body) => body.zIndex),
    [-1],
  );
  const sprite = fx.drop(actor, 140, 94, 96);
  const victim = {
    sprite,
    player: undefined,
    texture: actor,
    sx: sprite.scale.x,
    sy: sprite.scale.y,
    startAngle: sprite.rotation,
    x: 140,
    y: -48,
    w: 94,
    h: 96,
    blood: 0x873288,
    from: 0,
    at: 0.6,
    index: 0,
  };
  beam.finish(victim);
  beam.finish(victim);
  beam.dispose();
  assert.deepEqual(bounds(upper[0]), [375, 32, 192, 96]);
  assert.deepEqual(bounds(lower[0]), [375, 128, 192, 95]);
  assert.deepEqual([new Set(upper).size, new Set(lower).size], [1, 1]);
  const parts = [...upper, ...lower];
  assert.deepEqual(
    parts.map((p) => p.destroyed),
    [false, false, false, false],
  );
  fx.view.destroy({ children: true });
  floor.view.destroy({ children: true });
  art.dispose();
  assert.deepEqual(
    parts.map((p) => p.destroyed),
    [true, true, true, true],
  );
});
