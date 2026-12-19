import { theatre } from '../support/theatre';
import { plasmaTerminal } from '../support/plasma';
import { EVIL_EYE, stopArt } from '../../src/view/players/program';
import { standardRoute } from '../../src/sim/content/realms';
import assert from 'node:assert/strict';
import test from 'node:test';
import { Litter } from '../../src/view/arena/litter';
import type { FuryArt } from '../../src/view/art';
import { Laser } from '../../src/view/supers/laser';
import type { Theatre } from '../../src/view/supers/weapon';
import { shaderCanvas } from '../support/shader-canvas';

type Picture = ReturnType<FuryArt['get']>;

function bounds(picture: Picture | undefined) {
  if (!picture) return [];
  const { x, y, width, height } = picture.frame;
  return [x, y, width, height];
}

void test('the laser reuses both halves of a sheet actor until the run releases the picture', async (t) => {
  shaderCanvas(t);
  const art = theatre(t, 768, 512);
  const path = '/arcade/odd.webp';
  await Promise.all([art.load(path), art.load(EVIL_EYE)]);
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
    uid: 1,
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

void test('a moving Evil Eye keeps both beam ends on the pupil and waist through recoil and a phone turn', async (t) => {
  shaderCanvas(t);
  const route = standardRoute();
  assert.deepEqual(
    [7, 8, 25].map((stop) => stopArt(route, stop).has(EVIL_EYE)),
    [false, true, true],
  );
  const art = theatre(t, 724, 416);
  await art.load(EVIL_EYE);
  const actors = new Litter().view;
  const floor = new Litter().view;
  const layout = { span: 290, ground: 468, zoom: 0.72 };
  const quiet = () => {};
  const plays: string[] = [];
  const on = {
    art,
    stage: { actors, floor, layout, shake: quiet },
    ink: { heat: quiet, flash: quiet, impact: quiet },
    cues: { play: (id: string) => plays.push(id) },
  } as unknown as Theatre;
  for (const side of [-1, 1] as const) {
    layout.span = 290;
    plays.length = 0;
    const beam = new Laser(on, side);
    const pupil = actors.getChildByLabel('pupil', true);
    const ray = actors.getChildByLabel('plasma', true);
    const tear = actors.getChildByLabel('weeper', true);
    if (!pupil || !ray || !tear) assert.fail('missing Evil Eye part');
    assert.deepEqual(
      actors.children[0]?.children.map((piece) => piece.label),
      ['eyelid', 'weeper', 'plasma'],
    );
    beam.age = 0.34;
    beam.step(0.02);
    assert.equal(ray.visible, false);
    const positions = [];
    for (const age of [0.38, 0.45, 0.72, 0.88, 1.04]) {
      if (age === 0.72) {
        layout.span = 534;
        layout.ground = 227;
        layout.zoom = 0.86;
        actors.rotation = 0.18;
        actors.scale.set(0.81);
      }
      beam.age = age;
      beam.step(0.02);
      assert.equal(ray.visible, true);
      const start = plasmaTerminal(ray, -1);
      const end = plasmaTerminal(ray, 1);
      if (!start || !end) assert.fail('beam went missing');
      const disc = pupil.toGlobal({ x: 0, y: 0 });
      assert.ok(Math.hypot(start.x - disc.x, start.y - disc.y) < 0.001);
      const target = actors.toLocal(end);
      assert.ok(Math.abs(target.y + 62) < 0.001);
      assert.ok(target.x * side >= 129.99);
      positions.push(pupil.x);
    }
    assert.ok(Math.max(...positions) - Math.min(...positions) > 29);
    assert.deepEqual(plays, ['laser-windup', 'laser-fire', 'laser-purr']);
    beam.age = 1.25;
    beam.step(0.01);
    assert.equal(ray.visible, false);
    assert.equal(tear.visible, true);
    beam.dispose();
    assert.deepEqual([actors.children.length, floor.children.length], [0, 0]);
    layout.ground = 468;
    layout.zoom = 0.72;
    actors.rotation = 0;
    actors.scale.set(1);
  }
  actors.destroy();
  floor.destroy();
});
