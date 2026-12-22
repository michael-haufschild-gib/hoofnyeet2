import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { signal, stream } from '../../../../packages/core/src/index';
import type {
  FrameInfo,
  ViewContext,
} from '../../../../packages/host/src/index';
import type { RenderHost } from '../../../../packages/render/src/index';
import {
  FakePlatform,
  FakeRenderHost,
} from '../../../../packages/testkit/src/index';
import { createFury } from '../../src/sim/sim';
import { PHASE_TIME } from '../../src/sim/tuning';
import type { FuryEvent, FuryState } from '../../src/sim/types/types';
import { Litter } from '../../src/view/arena/litter';
import type { FuryKit } from '../../src/view/context';
import { Acts } from '../../src/view/gear/acts';
import { FuryScene } from '../../src/view/scene';
import { fitLayout } from '../../src/view/stage';
import { soundHall } from '../opening/sound-room';
import { theatre } from '../support/theatre';
import { letteringSurface } from '../support/lettering';

async function tally(t: TestContext, acts?: Acts) {
  const art = theatre(t);
  letteringSurface(t);
  const { audio, engine, context, frames } = await soundHall(t);
  const page = new FakePlatform();
  const released: boolean[] = [];
  const render = Object.assign(new FakeRenderHost(), {
    trackPicture() {},
    renderer: {
      generateTexture: () => ({
        destroy: (source: boolean) => released.push(source),
      }),
    },
  });
  let elapsed = 0;
  let moved = 0;
  let resting = 0;
  const kit = {
    covered: signal<FuryState | null>(null),
    audio,
    art,
    session: {
      layout: fitLayout(page.viewport.get()),
      handle() {
        ticks++;
      },
      update(
        _s: FuryState,
        _at: number,
        dt: number,
        _taps: readonly unknown[],
        quiet = false,
      ) {
        if (quiet) resting++;
        draws++;
        moved += dt;
      },
      finishReport(dt: number) {
        elapsed += dt;
        acts?.update(dt);
        return acts?.idle;
      },
      resize() {},
      dispose() {},
    },
  } as unknown as FuryKit;
  let draws = 0;
  let ticks = 0;
  const ctx = {
    render,
    layout: page.viewport,
    cues: { play() {} },
    seed: 11,
  } as unknown as ViewContext<RenderHost>;
  const scene = new FuryScene(ctx, kit, true, page);
  t.after(() => {
    scene.dispose();
    render.dispose();
    page.dispose();
  });
  const s = createFury({ seed: 11 });
  const f: FrameInfo = {
    layout: page.viewport.get(),
    tick: 1,
    simTime: 0,
    renderTime: 0,
    hz: 120,
    alpha: 0,
    paused: false,
    preview: [],
    tier: 0,
  };
  const draw = (n: number, events: readonly FuryEvent[] = []) => {
    frames.ms = 1000 + (n * 1000) / 60;
    for (let i = 0; i < 2; i++)
      scene.tick(s, i === 0 ? events : [], {
        tick: n * 2 - 1 + i,
        hz: 120,
        inFrame: i,
        rng: () => stream(11, 'test'),
      });
    return scene.frame(s, {
      ...f,
      tick: n * 2,
      simTime: n / 60,
      renderTime: n / 60,
    });
  };
  return {
    scene,
    kit,
    s,
    f,
    page,
    render,
    engine,
    context,
    draw,
    count: () => [ticks, draws],
    encore: () => elapsed,
    moved: () => moved,
    resting: () => resting,
    released,
    frames,
  };
}

async function funeral(t: TestContext, acts?: Acts) {
  const room = await tally(t, acts);
  const { s, kit, draw } = room;
  s.phase = 'dead';
  kit.audio.music.restart();
  kit.audio.music.cue('farm', 1, 0);
  kit.audio.music.begin('live');
  for (let i = 1; i <= 90; i++) draw(i);
  return room;
}

void test('a mounted death report retires the hidden cast while a late song joins once and the next state still draws', async (t) => {
  const { scene, kit, s, f, engine, context, draw, count, encore } =
    await funeral(t);
  assert.deepEqual(count(), [180, 90]);
  kit.covered.set(s);
  await engine.sounds.decode('farm', new Uint8Array(30 * 48000), {
    group: 'field',
    use: 'music',
  });
  let covered = 0;
  for (let i = 91; i <= 690; i++) if (draw(i) === 'covered') covered++;
  assert.deepEqual(count(), [180, 90]);
  assert.equal(covered, 600);
  assert.equal(Math.round(encore() * 120), 1200);
  assert.deepEqual(
    context.started.map((voice) => voice.loopEnd),
    [30],
  );
  const next = createFury({ seed: 11 });
  next.phase = 'dead';
  scene.frame(next, f);
  assert.deepEqual(count(), [180, 91]);
});

void test('a death report waits for both the last delayed act and the surviving song before releasing the pump', async (t) => {
  const layer = new Litter().view;
  t.after(() => layer.destroy({ children: true }));
  const acts = new Acts(layer);
  const { s, kit, engine, context, draw } = await funeral(t, acts);
  kit.covered.set(s);
  assert.equal(draw(91), 'covered');
  let glasses = 0;
  acts.after(0.03, () => {
    glasses++;
    acts.play(0.04, new Litter().view, () => {});
  });
  await engine.sounds.decode('farm', new Uint8Array(30 * 48000), {
    group: 'field',
    use: 'music',
  });
  assert.equal(draw(92), 'covered');
  assert.equal(draw(93), 'covered');
  const counts = () => [glasses, context.started.length, layer.children.length];
  assert.deepEqual(counts(), [1, 1, 1]);
  assert.equal(draw(94), 'covered');
  assert.equal(draw(95), 'covered');
  assert.equal(draw(96), 'retired');
  assert.deepEqual(counts(), [1, 1, 0]);
});

void test('a paused fight holds one presentation and refreshes on layout, context recovery, tier changes and resume', async (t) => {
  const { scene, render, s, f, count, page } = await tally(t);
  const held = { ...f, paused: true };
  for (let i = 0; i < 599; i++) scene.frame(s, held);
  assert.equal(scene.frame(s, held), 'still');
  assert.deepEqual(count(), [0, 1]);
  page.resize({ width: 390, height: 844 });
  scene.layout(page.viewport.get());
  scene.frame(s, held);
  scene.frame(s, held);
  render.lose();
  render.restore();
  scene.frame(s, held);
  scene.frame(s, held);
  render.lose();
  render.recreate();
  scene.frame(s, held);
  scene.frame(s, { ...held, tier: 1 });
  assert.deepEqual(count(), [0, 5]);
  scene.frame(s, f);
  scene.frame(s, held);
  scene.frame(s, held);
  assert.deepEqual(count(), [0, 7]);
});

void test('the perk tray covers only its own live pick and keeps advancing the cast through to travel', async (t) => {
  const { kit, s, scene, f, draw, count, encore, released } = await tally(t);
  s.phase = 'pick';
  assert.equal(draw(1), undefined);
  kit.covered.set(s);
  for (let i = 2; i <= 91; i++) assert.equal(draw(i), 'covered');
  assert.deepEqual(count(), [182, 91]);
  assert.equal(encore(), 0);
  const other = createFury({ seed: 11 });
  other.phase = 'pick';
  assert.equal(scene.frame(other, f), undefined);
  kit.covered.set(null);
  assert.equal(draw(92), undefined);
  kit.covered.set(s);
  assert.deepEqual(released, []);
  s.phase = 'travel';
  assert.equal(draw(93), undefined);
  assert.deepEqual(count(), [186, 94]);
  assert.deepEqual(released, [true]);
  draw(94);
  assert.deepEqual(released, [true]);
});

void test('an opaque tray rests only after the last full departure, still hearing bribes and the first travel tick', async (t) => {
  const { kit, s, draw, count, moved, resting } = await tally(t);
  s.phase = 'pick';
  kit.covered.set(s);
  let frame = 0;
  const settling = Math.round(PHASE_TIME.clear * 60);
  for (let i = 0; i < settling; i++) draw(++frame);
  assert.equal(resting(), 0);
  for (let i = 0; i < 600; i++) assert.equal(draw(++frame), 'covered');
  assert.equal(resting(), 600);
  assert.deepEqual(count(), [2 * settling, frame]);
  assert.equal(Math.round(moved() * 120), frame * 2);
  assert.equal(draw(++frame, [{ type: 'reroll', paid: true }]), 'covered');
  assert.deepEqual(count(), [2 * settling + 2, frame]);
  for (let i = 0; i < settling; i++) draw(++frame);
  assert.equal(resting(), 600);
  draw(++frame);
  assert.equal(resting(), 601);
  s.phase = 'travel';
  const prior = moved();
  assert.equal(draw(++frame), undefined);
  assert.equal(resting(), 601);
  assert.deepEqual(count(), [4 * settling + 4, frame]);
  assert.equal(Math.round((moved() - prior) * 120), 2);
});

void test('a tray turns its full pose back on after rotation, recovery, pause or uncovering', async (t) => {
  const { s, f, draw, kit, scene, render, page, resting } = await tally(t);
  s.phase = 'pick';
  kit.covered.set(s);
  let n = 0;
  const settle = () => {
    for (let i = 0; i <= Math.round(PHASE_TIME.clear * 60); i++) draw(++n);
  };
  settle();
  assert.equal(resting(), 1);
  page.resize({ width: 320, height: 568 });
  scene.layout(page.viewport.get());
  settle();
  assert.equal(resting(), 2);
  render.lose();
  render.restore();
  settle();
  assert.equal(resting(), 3);
  render.lose();
  render.recreate();
  settle();
  assert.equal(resting(), 4);
  const paused = { ...f, paused: true };
  assert.equal(scene.frame(s, paused), 'covered');
  assert.equal(scene.frame(s, paused), 'covered');
  settle();
  assert.equal(resting(), 5);
  kit.covered.set(null);
  assert.equal(draw(++n), undefined);
  assert.equal(resting(), 5);
});

void test('a stall and a lingering detonation cannot skip the last tray animations', async (t) => {
  const { kit, scene, s, f, draw, resting, moved } = await tally(t);
  s.phase = 'pick';
  kit.covered.set(s);
  const gap = Math.round(f.hz * PHASE_TIME.clear);
  for (let tick = 1; tick <= gap; tick++)
    scene.tick(s, [], {
      tick,
      hz: f.hz,
      inFrame: tick - 1,
      rng: () => stream(11, 'test'),
    });
  scene.frame(s, { ...f, tick: gap });
  assert.equal(moved(), 0.05);
  let n = gap / 2;
  draw(++n);
  assert.equal(resting(), 0);
  s.meter.detonationTick = gap;
  for (let i = 0; i < gap; i++) draw(++n);
  assert.equal(resting(), 0);
  delete s.meter.detonationTick;
  for (let i = 0; i <= gap / 2; i++) draw(++n);
  assert.equal(resting(), 1);
});

void test('an undrawn Fury tick follows a late music cue once and the next frame moves both ticks together', async (t) => {
  const { scene, s, f, kit, frames, engine, context, count, moved } =
    await tally(t);
  s.phase = 'wave';
  const { music } = kit.audio;
  music.restart();
  music.cue('farm', 1, 0);
  music.begin('live');
  await engine.sounds.decode('farm', new Uint8Array(30 * 48000), {
    group: 'field',
    use: 'music',
  });
  const advance = (tick: number) => {
    frames.ms = 1000 + (tick * 1000) / 120;
    scene.tick(s, [], {
      tick,
      hz: 120,
      inFrame: 0,
      rng: () => stream(11, 'test'),
    });
    return { ...f, tick, simTime: tick / 120, renderTime: tick / 120 };
  };
  scene.frame(s, advance(1));
  assert.equal(context.started.length, 0);
  scene.between(s, advance(2));
  assert.equal(context.started.length, 1);
  assert.deepEqual(count(), [2, 1]);
  assert.equal(moved(), 1 / 120);
  scene.frame(s, advance(3));
  assert.deepEqual(count(), [3, 2]);
  assert.equal(moved(), 3 / 120);
  assert.equal(context.started.length, 1);
});
