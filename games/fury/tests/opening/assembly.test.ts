import assert from 'node:assert/strict';
import test from 'node:test';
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
import type { StageHost } from '../../src/view/stage';
import { Gore } from '../../src/view/gore';
import { shaderCanvas } from '../support/shader-canvas';
import { theatre } from '../support/theatre';
import { openingRoom } from './sound-room';

void test('a failed first pose leaves no stage or renderer listener after the level ends', async (t) => {
  const { audio } = await openingRoom(t, 128);
  const options = { seed: 11 };
  const kit = await prepareFury(audio, options);
  const cues = new FuryCues({ play() {} }, audio);
  const root = new Litter().view;
  const renderer = { background: { color: 0 } };
  const render = Object.assign(new FakeRenderHost(), { stage: root, renderer });
  const host = render as unknown as StageHost;
  const platform = new FakePlatform();
  const size = platform.viewport.get();
  const s = createFury(options);
  t.mock.method(kit.art, 'common', () => {
    throw new Error('Pose unavailable');
  });
  try {
    assert.throws(
      () => new FurySession(host, size, { ...kit, cues }, s),
      /Pose unavailable/,
    );
    assert.equal(root.children.length, 3);
    render.scope('level').dispose();
    assert.equal(root.children.length, 0);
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

void test('the first falling body lands in the local world without requesting another warmup at stage entry', async (t) => {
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
  try {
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
  } finally {
    gore.dispose();
    level.dispose();
    layer.destroy({ children: true });
  }
});
