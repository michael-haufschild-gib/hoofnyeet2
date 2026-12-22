import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import type { Tier } from '../../../../packages/core/src/index';
import { standardRoute } from '../../src/sim/content/realms';
import { Arena } from '../../src/view/arena/arena';
import { DoomSun } from '../../src/view/arena/doom';
import { SKY_INKS } from '../../src/view/arena/parallax';
import { SkyStrip } from '../../src/view/fx/sky-strip';
import type { WorldAtmosphere } from '../../src/view/fx/world-atmosphere';
import { composePicture } from '../../src/view/scenery/composition';
import { fitLayout, type StageHost } from '../../src/view/stage';
import { knockoutStage } from '../interval/knockout';
import { letteringSurface } from '../support/lettering';
import { shaderCanvas } from '../support/shader-canvas';
import { midwayScene } from './workshop';

function skyLayout(width = 390, height = 844, inset = 0) {
  return fitLayout({
    width,
    height,
    dpr: 2,
    safe: { left: inset, right: inset, top: 0, bottom: inset ? 21 : 0 },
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
  const { lane, width } = skyLayout();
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
  const { width, lane, ground } = skyLayout();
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

async function stageWeather(t: TestContext) {
  letteringSurface(t);
  const { stage, art, host } = await knockoutStage(t, true);
  let current: Tier = 0;
  t.mock.method(host.quality, 'get', () => current);
  Object.assign(host.renderer, { generateTexture: () => ({ destroy() {} }) });
  await art.prepareStop(standardRoute(), 0);
  const arena = new Arena(stage, art, host as unknown as StageHost, () => 0.5);
  arena.crowd.setRealm('farm');
  const sky = stage.air.children.find(
    (child): child is WorldAtmosphere['view'] =>
      child.label === 'world-atmosphere' && 'shader' in child,
  );
  if (!sky) assert.fail('Missing arena weather');
  const read = (key: string): unknown => {
    const group: unknown = sky.shader?.resources.weather;
    if (!group || typeof group !== 'object' || !('uniforms' in group))
      assert.fail('Missing weather uniforms');
    return Reflect.get(Object(group.uniforms), key);
  };
  const draw = (tier: Tier, time: number, layout = stage.layout) => {
    current = tier;
    arena.update(time, 1 / 60, layout, 0);
  };
  return { arena, sky, read, draw };
}

void test('arena weather trims detail at tier two and recovers the new sky after a hidden crossing', async (t) => {
  const { arena, sky, read, draw } = await stageWeather(t);
  try {
    arena.scroll = 1050;
    for (const tier of [0, 1, 2] as const) {
      draw(tier, 16);
      assert.equal(sky.visible, true);
      assert.equal(sky.alpha, tier === 2 ? 0.65 : 1);
      assert.equal(read('uDetail'), tier === 2 ? 0.7 : 1);
      assert.equal(read('uTime'), 16);
      assert.equal(read('uDrift'), 0.25);
    }
    const wide = skyLayout(568, 320);
    draw(3, 20);
    assert.equal(sky.visible, false);
    arena.prepareSky('reef');
    arena.realm = 'reef';
    draw(3, 24, wide);
    assert.equal(sky.visible, false);
    draw(2, 32, wide);
    assert.equal(sky.visible, true);
    assert.equal(read('uWorld'), 6);
    assert.equal(read('uDetail'), 0.7);
    assert.deepEqual(
      read('uField'),
      new Float32Array([568, wide.ground, 0.5, 0.25]),
    );
    draw(0, 48);
    assert.equal(sky.alpha, 1);
    assert.equal(read('uDetail'), 1);
  } finally {
    arena.dispose();
  }
});

void test('reduced arena weather holds both sky clocks and camera drift while the track keeps rolling', async (t) => {
  const { arena, sky, read, draw } = await stageWeather(t);
  try {
    arena.motion = 'reduced';
    arena.speed = 630;
    for (const time of [8, 16]) {
      draw(1, time);
      assert.deepEqual([read('uTime'), read('uDrift')], [0, 0]);
    }
    assert.equal(arena.crowd.motion, 'reduced');
    assert.equal(arena.flyby.motion, 'reduced');
    arena.realm = 'flume';
    for (const time of [24, 32]) {
      draw(2, time);
      const field = read('uField');
      if (!(field instanceof Float32Array)) assert.fail('Missing flume sky');
      assert.deepEqual([field[2], field[3]], [0, 0]);
      assert.equal(sky.blendMode, 'add');
      assert.equal(sky.alpha, 0.32);
    }
    assert.equal(arena.scroll, 42);
  } finally {
    arena.dispose();
  }
});

function sunCue(t: TestContext, level: number, stop = level - 1) {
  shaderCanvas(t);
  const renderer = {
    generateTexture: () => ({ destroy: () => undefined }),
  };
  const sun = new DoomSun(
    renderer as unknown as ConstructorParameters<typeof DoomSun>[0],
  );
  sun.stop = stop;
  sun.venue = level;
  t.after(() => sun.view.destroy({ children: true }));
  const disc = sun.view.getChildByLabel('solar-disc');
  if (!disc) throw new Error('Missing sun');
  return { sun, disc };
}

void test('the rising Sun keeps the actors in view through a wreck on phones and desktop', (t) => {
  for (const [level, part] of [
    [21, 'skull'],
    [24, 'marshal'],
    [24, 'brawler'],
    [32, 'brow'],
    [35, 'worry'],
    [36, 'hatchling'],
  ] as const) {
    const { rig, frame, find } = midwayScene(t, level);
    const face = find(part);
    const { sun, disc } = sunCue(t, level);
    rig.wreck(1.51);
    rig.kick(2.62, -1);
    rig.kick(2.62, 1);
    for (const layout of [
      skyLayout(568, 320, 44),
      skyLayout(844, 390),
      skyLayout(1280, 720),
      skyLayout(768, 1024),
      skyLayout(320, 568),
    ]) {
      const { width, ground, lane } = layout;
      const { span, top, pan } = composePicture(
        null,
        width,
        ground,
        lane,
        level,
      );
      rig.view.position.set(width / 2 + pan - span / 2, top);
      rig.view.scale.set(span / 1536);
      for (const time of [2.2, 2.79, 3.3, 4.41]) {
        frame(time);
        sun.update(time, 1, layout);
        const b = face.getBounds();
        const dx = (b.minX + b.maxX) / 2 - disc.x;
        const dy = (b.minY + b.maxY) / 2 - disc.y;
        // Even the disc's feathered edge ends a quarter of the way across the quad.
        const margin = Math.hypot(dx, dy) - disc.scale.x * 0.25;
        assert.ok(
          margin > 7 * layout.zoom,
          level + ' ' + part + ' at ' + width + 'px, margin ' + margin,
        );
        assert.equal(sun.view.visible, true);
      }
    }
  }
});

void test('the Sun keeps its apparent progress through a held rotation and returns small two stops after its fight', (t) => {
  const { sun, disc } = sunCue(t, 24);
  const phone = skyLayout();
  const desktop = skyLayout(1920, 1080);
  sun.update(8, 1, desktop);
  const units = disc.scale.x / desktop.zoom;
  assert.ok(Math.abs(units - 364) < 0.001);
  sun.update(8, 0, phone);
  assert.ok(Math.abs(disc.scale.x - units * phone.zoom) < 0.001);
  sun.down = true;
  sun.update(9, 0.05, phone);
  assert.equal(sun.view.visible, false);
  sun.down = false;
  for (const stop of [24, 25]) {
    sun.stop = stop;
    sun.update(12, 0.05, phone);
    assert.equal(sun.view.visible, false);
  }
  sun.stop = 26;
  sun.update(15, 0.05, phone);
  assert.equal(sun.view.visible, true);
  assert.ok(disc.scale.x > 0 && disc.scale.x < 94 * phone.zoom);
});

void test('the Sun watches the first airborne body, flinches on impact and settles without swelling during a pileup', (t) => {
  const { sun, disc } = sunCue(t, 24);
  const layout = skyLayout();
  sun.update(1, 1, layout);
  const size = disc.scale.x;
  sun.watch(1.22, 1);
  sun.watch(1.24, -1);
  sun.update(1.2, 0.02, layout);
  const lean = disc.rotation;
  assert.ok(lean > 0.1);
  sun.update(1.2, 0, layout);
  assert.equal(disc.rotation, lean);
  sun.update(1.38, 0.04, layout);
  assert.ok(disc.rotation < -0.15);
  assert.equal(disc.scale.x, size);
  assert.equal(disc.scale.y, size);
  sun.update(1.77, 0.05, layout);
  assert.ok(disc.rotation > 0 && disc.rotation < lean);
  sun.update(2.55, 0.05, layout);
  assert.equal(Math.abs(disc.rotation), 0);
  sun.watch(4.4, -1);
  sun.update(4.38, 0.05, layout);
  assert.ok(disc.rotation < -0.1);
});

void test('the Sun grows at every stop on a shuffled tour and keeps its grin between the meters on a notched phone', (t) => {
  const { sun, disc } = sunCue(t, 24, 2);
  const layout = skyLayout(568, 320, 44);
  let previous = 0;
  for (let stop = 2; stop < 12; stop++) {
    const at = stop * 3;
    sun.stop = stop;
    sun.update(at, 1, layout);
    assert.ok(disc.scale.x > previous);
    previous = disc.scale.x;
    sun.watch(at + 0.22, stop % 2 ? -1 : 1);
    for (const age of [0.21, 0.38]) {
      sun.update(at + age, 0.05, layout);
      for (const side of [-1, 1]) {
        const lip = disc.toGlobal({ x: side * 0.16, y: 0.095 });
        const eye = disc.toGlobal({ x: side * 0.085, y: -0.067 });
        assert.ok(lip.x > layout.board.rageEnd);
        assert.ok(lip.x < layout.board.weaponStart);
        assert.ok(eye.y > 0 && lip.y < layout.lane);
      }
    }
  }
});

void test('the last clock keeps the blue giant’s pupils and grin below a long command even at full flinch', (t) => {
  for (const [width, height] of [
    [1280, 720],
    [844, 390],
  ] as const) {
    const { sun, disc } = sunCue(t, 36);
    const layout = skyLayout(width, height);
    const at = 2436 / 120;
    sun.update(at, 1, layout);
    sun.watch(at + 0.22, -1);
    for (const age of [0, 0.22, 0.39, 0.81]) {
      sun.update(at + age, 0.05, layout);
      assert.ok(disc.scale.x > 360 * layout.zoom);
      for (const side of [-1, 1]) {
        const eye = disc.toGlobal({ x: side * 0.085, y: -0.031 });
        const lip = disc.toGlobal({ x: side * 0.16, y: 0.061 });
        assert.ok(eye.y > layout.sky.bottom);
        assert.ok(lip.y > layout.board.bottom);
        assert.ok(lip.y < layout.lane);
      }
      const teeth = disc.toGlobal({ x: 0, y: 0.156 });
      assert.ok(teeth.y < layout.lane);
    }
  }
});
