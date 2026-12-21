import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { setImmediate } from 'node:timers/promises';
import { createScope } from '../../../../packages/core/src/index';
import {
  unownedPass,
  type PassRegistry,
} from '../../../../packages/render/src/index';
import { loadPhysics } from '../../../../packages/physics/src/index';
import {
  FakePlatform,
  FakeRenderHost,
} from '../../../../packages/testkit/src/index';
import { FuryCues } from '../../src/audio/player';
import { FurySession } from '../../src/session';
import { createFury } from '../../src/sim/sim';
import { Litter } from '../../src/view/arena/litter';
import { prepareFury } from '../../src/view/context';
import { fitLayout, type StageHost } from '../../src/view/stage';
import { Gore } from '../../src/view/gore';
import { marchingSheep } from '../combat/entrants';
import { shaderCanvas } from '../support/shader-canvas';
import { theatre } from '../support/theatre';
import { openingRoom } from './sound-room';

async function openingStage(t: TestContext) {
  const { audio } = await openingRoom(t, 128);
  const options = { seed: 11 };
  const kit = await prepareFury(audio, options);
  const cues = new FuryCues({ play() {} }, audio);
  return { kit, cues, state: createFury(options), stage: new Litter().view };
}

void test('a failed first pose leaves no stage or renderer listener after the level ends', async (t) => {
  const { kit, cues, state, stage } = await openingStage(t);
  const renderer = { background: { color: 0 } };
  const render = Object.assign(new FakeRenderHost(), { stage, renderer });
  const host = render as unknown as StageHost;
  const platform = new FakePlatform();
  const size = platform.viewport.get();
  t.mock.method(kit.art, 'common', () => {
    throw new Error('Pose unavailable');
  });
  try {
    assert.throws(
      () => new FurySession(host, size, { ...kit, cues }, state),
      /Pose unavailable/,
    );
    assert.equal(stage.children.length, 3);
    render.scope('level').dispose();
    assert.equal(stage.children.length, 0);
    renderer.background.color = 0;
    render.lose();
    render.recreate();
    assert.equal(renderer.background.color, 0);
  } finally {
    kit.art.dispose();
    render.dispose();
    platform.dispose();
  }
});

void test('releasing a level after the last rider dismounts frees its pooled body and detached joints', async (t) => {
  const { kit, cues, state, stage } = await openingStage(t);
  const screen = {
    width: 320,
    height: 568,
    dpr: 2,
    safe: { left: 0, top: 0, bottom: 0, right: 0 },
  };
  const level = createScope('level');
  const child = level.child.bind(level);
  const slot = Object.assign(level, {
    child: (name: string) =>
      Object.assign(child(name), {
        target: () => kit.art.common('carnage/splat'),
      }),
  });
  const use: PassRegistry['use'] = (pass, scope) =>
    scope.own(Object.assign(unownedPass(pass), { prepare() {} }));
  const renderer = {
    background: {},
    screen,
    resolution: 1,
    render() {},
    generateTexture: () => ({ destroy() {} }),
  };
  const render = Object.assign(new FakeRenderHost({ tier: 3 }), {
    stage,
    renderer,
    passes: { use },
    scope: () => slot,
  });
  const host = render as unknown as StageHost;
  try {
    const run = new FurySession(host, screen, { ...kit, cues }, state);
    state.phase = 'wave';
    marchingSheep(state, 0.3, 1).riders = 6;
    run.update(state, 0, 0, []);
    const rider = stage.getChildByLabel('rider', true);
    if (!rider) assert.fail('Missing rider');
    const joints = rider.children.slice();
    assert.equal(joints.length, 4);
    state.enemies.length = 0;
    run.update(state, 0, 0, []);
    assert.equal(rider.parent, null);
    assert.equal(rider.destroyed, false);
    level.dispose();
    run.dispose();
    assert.equal(rider.destroyed, true);
    assert.equal(joints.filter((part) => part.destroyed).length, 4);
    assert.equal(stage.children.length, 0);
  } finally {
    level.dispose();
    render.dispose();
    stage.destroy({ children: true });
    kit.art.dispose();
  }
});

for (const exit of ['handoff', 'failed font', 'closed page']) {
  void test(`first contact borrows the opening while fonts load and stops before ${exit}`, async (t) => {
    const { audio } = await openingRoom(t, 128);
    const page = createScope('page');
    const physics = await loadPhysics();
    const order: string[] = [];
    t.mock.method(physics, 'warmContacts', () => {
      order.push('warm');
      return () => {
        order.push('stop');
      };
    });
    let release = () => {};
    const waiting = new Promise<void>((go) => {
      release = go;
    });
    t.mock.method(document.fonts, 'load', async (face: string) => {
      if (face.includes('Lilita')) {
        await waiting;
        if (exit === 'failed font') throw new Error('Lost font');
      }
      return [];
    });
    const opening = prepareFury(
      audio,
      { seed: 11 },
      undefined,
      undefined,
      page,
    );
    await setImmediate();
    if (exit === 'closed page') page.dispose();
    order.push('release');
    release();
    if (exit === 'handoff') {
      const kit = await opening;
      assert.equal(kit.physics, physics);
      kit.art.dispose();
    } else {
      await assert.rejects(
        opening,
        exit === 'failed font' ? /Lost font/ : /AbortError/,
      );
    }
    order.push('done');
    page.dispose();
    assert.deepEqual(
      order,
      exit === 'closed page'
        ? ['warm', 'stop', 'release', 'done']
        : ['warm', 'release', 'stop', 'done'],
    );
  });
}

void test('quitting before physics arrives leaves first contact available for Retry', async (t) => {
  const { audio } = await openingRoom(t, 128);
  const page = createScope('page');
  const physics = await loadPhysics();
  const warm = t.mock.method(physics, 'warmContacts');
  const first = prepareFury(audio, { seed: 11 }, undefined, undefined, page);
  page.dispose();
  await assert.rejects(first, /AbortError/);
  assert.equal(warm.mock.callCount(), 0);
  const retry = await prepareFury(audio, { seed: 11 });
  retry.art.dispose();
  assert.equal(warm.mock.callCount(), 1);
});

async function openingGore(t: TestContext) {
  shaderCanvas(t);
  const art = theatre(t, 96, 96);
  await art.prepareCommon();
  const layer = new Litter().view;
  const level = createScope('level');
  const use: PassRegistry['use'] = (pass, scope) =>
    scope.own(unownedPass(pass));
  const child = () =>
    Object.assign(level.child('gore'), {
      target: () => art.common('carnage/splat'),
    });
  const host = {
    renderer: { render() {} },
    passes: { use },
    scope: () => ({ child }),
  };
  const gore = new Gore(
    layer,
    layer,
    art,
    host as unknown as ConstructorParameters<typeof Gore>[3],
    () => 0.5,
  );
  t.after(() => {
    gore.dispose();
    level.dispose();
    layer.destroy({ children: true });
  });
  return { gore, layer };
}

void test('the first falling body lands in the local world without requesting another warmup at stage entry', async (t) => {
  const { gore } = await openingGore(t);
  const physics = await loadPhysics();
  const warm = t.mock.method(physics, 'warmContacts');
  gore.prepare(physics);
  const world = gore.world();
  const body = world?.fling(
    { x: 0, y: -38, w: 20, h: 20, vx: 0, vy: 20, spin: 0 },
    0,
  );
  world?.advance(240);
  assert.equal(Math.round(body?.at[4] ?? 0), -4);
  assert.equal(gore.world(), world);
  assert.equal(warm.mock.callCount(), 0);
});

void test('successive crossings keep a single spray pool through landings, flips and a final hard reset', async (t) => {
  const { gore, layer } = await openingGore(t);
  const layout = fitLayout({
    width: 320,
    height: 568,
    dpr: 2,
    safe: { left: 0, right: 0, top: 0, bottom: 0 },
  });
  const floor = layer.children.length;
  gore.spray(0, -80, 0xff0000, 320, 1);
  const original = new Set(layer.children.slice(floor));
  assert.equal(original.size, 320);
  assert.equal(gore.airborne, true);
  gore.update(1, layout);
  assert.equal(gore.airborne, false);
  assert.equal(layer.children.length, floor);
  for (const active of [0, 21, 320]) {
    gore.spray(0, -80, 0xff0000, active, 1);
    gore.partSpray({ x: 0, y: -80 });
    assert.equal(gore.airborne, active !== 0);
    assert.equal(gore.backspray.children.length, active);
    gore.wipe('travel');
    assert.equal(gore.backspray.children.length, 0);
    assert.equal(gore.airborne, false);
    assert.equal(layer.children.length, floor);
    gore.giblets(0, -80, 0xffff00, 1, -1);
    gore.spray(0, -80, 0x00ff00, 319, -1);
    const fresh = layer.children.slice(floor);
    assert.equal(fresh.length, 320);
    assert.equal(fresh.filter((p) => original.has(p)).length, 320);
    assert.deepEqual(
      fresh.slice(0, 2).map((p) => p.tint),
      [0xffffff, 0x00ff00],
    );
    gore.wipe('travel');
  }
  gore.wipe();
  assert.equal([...original].filter((p) => p.destroyed).length, 320);
});
