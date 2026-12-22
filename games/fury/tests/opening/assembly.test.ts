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
import { resolveTap } from '../../src/sim/combat/kick';
import { drivePosition, stepMissiles } from '../../src/sim/combat/missiles';
import { createFury } from '../../src/sim/sim';
import { STEP } from '../../src/sim/tuning';
import { Litter } from '../../src/view/arena/litter';
import { prepareFury } from '../../src/view/context';
import { directCombat } from '../../src/view/director';
import type { TicketHolder } from '../../src/view/players/fall';
import { laneDepth } from '../../src/view/players/runway';
import { fitLayout, type StageHost } from '../../src/view/stage';
import { Gore } from '../../src/view/gore';
import { marchingSheep } from '../combat/entrants';
import { stageWave } from '../combat/venue-run';
import { standsLayout } from '../controls/stand-fixture';
import { rehearseClimax } from '../convoy/press-stage';
import { fixedThrower } from '../riders/lane';
import { shaderCanvas } from '../support/shader-canvas';
import { isPaintedSprite, theatre } from '../support/theatre';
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

async function openingGore(t: TestContext, size = 96) {
  shaderCanvas(t);
  const art = theatre(t, size, size);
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
  return { gore, layer, art };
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

for (const [side, actor, organ, stride] of [
  [-1, 'flexPig', 'carnage/brain', 1],
  [1, 'nurse', 'carnage/heart', 4],
] as const) {
  void test(`a Rampage ${actor} releases one organ into the last phone contact at ${120 / stride} Hz before Rubber Bones returns`, async (t) => {
    const { art, gore } = await openingGore(t, 672);
    await art.load('/arcade/blood-drive.webp');
    const s = stageWave(50);
    s.meter.until = 9;
    s.mods.rubber = true;
    s.mods.driveSpan = 1.5;
    const source = marchingSheep(s, 0.28, side);
    source.actor = actor;
    source.born = -1;
    const layout = standsLayout(320, 568);
    const { show, cast, draw } = rehearseClimax(t, s, layout.span);
    show.gore = gore;
    show.art = art;
    show.stage.layout = layout;
    const launched: TicketHolder[] = [];
    show.front.follow = (uid, body) => {
      assert.equal(uid, source.uid);
      launched.push(body);
    };
    draw();
    resolveTap(s, side);
    const drive = s.missiles[0];
    if (!drive) assert.fail('Missing launch');
    assert.equal(drive.big, false);
    for (const ev of s.events)
      if (ev.type === 'kick' || ev.type === 'hit' || ev.type === 'kill')
        directCombat(show, s, ev);
    const far = fixedThrower(s, side, 372);
    const back = fixedThrower(s, side === 1 ? -1 : 1, 372);
    const through = (end: number) => {
      while (s.step < end) {
        s.time = ++s.step * STEP;
        stepMissiles(s);
        if ((s.step - 1) % stride !== 0) continue;
        draw();
        gore.update(Math.min(s.step, stride) * STEP, layout);
      }
    };
    through(6);
    assert.equal(cast.blows.held(source.uid, 'shoe'), true);
    assert.equal(launched.length, 0);
    through(13);
    assert.equal(cast.where(source.uid), null);
    const shot = launched[0]?.sprite;
    if (!isPaintedSprite(shot)) assert.fail('Missing flying organ');
    assert.equal(shot.texture, art.common(organ));
    const d = drivePosition(drive);
    const x = side * (d - laneDepth(layout.span, d));
    assert.ok(Math.abs(shot.x - x) < 0.01, `organ ${shot.x}, drive ${x}`);
    through(36);
    const target = cast.where(far);
    if (!target) assert.fail('Missing last opponent');
    through(37);
    assert.equal(s.events.find((e) => e.type === 'bowled')?.uid, far);
    assert.equal(shot.destroyed, false);
    assert.ok(Math.abs(shot.x - target.x) < 0.01);
    assert.ok(Math.abs(shot.y - target.y) < target.h / 2);
    assert.equal(shot.alpha, 1);
    through(73);
    assert.deepEqual(
      s.events.filter((e) => e.type === 'bowled').map((e) => e.uid),
      [far, back],
    );
    assert.equal(shot.destroyed, true);
    assert.equal(launched.length, 1);
  });
}
