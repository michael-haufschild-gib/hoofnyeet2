import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { signal } from '../../core/src/index.ts';
import { metronomeTaps } from '../../testkit/src/index.ts';
import { legacyPresenter, type Presenter } from '../src/index.ts';
import {
  game,
  type MetronomeTypes,
  play,
  rig,
  settled,
} from './support/rig.ts';

const OPTIONS = { seed: 7, level: 2 };
const SLOT = 1000 / 120;

async function show(t: TestContext, mobile = true) {
  const r = rig({ deviceClass: mobile ? 'mobile' : 'desktop' });
  t.after(() => r.host.dispose());
  const calls = { ticks: 0, covered: false, draws: 0, tracking: 0, ui: 0 };
  const moments: number[] = [];
  const witness: Presenter<MetronomeTypes> = {
    name: 'witness',
    tick(_, __, info) {
      if (info.tick) calls.ticks++;
    },
    between() {
      calls.tracking++;
    },
    frame(_, f) {
      moments.push(Math.round(f.renderTime * f.hz));
      calls.draws++;
      return calls.covered ? 'covered' : undefined;
    },
    dispose() {},
  };
  const def = game([], { scene: () => [witness], outcome: () => null });
  const run = r.host.start(
    {
      ...def,
      ui: (s, u) => {
        calls.ui++;
        return def.ui(s, u);
      },
    },
    OPTIONS,
  );
  await settled(run);
  const step = (slots = 1) =>
    r.platform.frame(r.platform.frames.ms + slots * SLOT);
  const playSecond = (hz: number) => {
    const at = r.platform.frames.ms;
    const { frames, draws } = r.render;
    play(r.platform, hz, at + 1000);
    return [r.render.frames - frames, r.render.draws - draws];
  };
  return { ...r, run, calls, moments, step, playSecond };
}

void test('a confirmed 120 Hz phone presents 60 even pictures with every tick, UI update, music clock and upload pass intact', async (t) => {
  const { render, playSecond, calls, moments, run } = await show(t);
  playSecond(120);
  const before = { ...calls };
  assert.deepEqual(playSecond(120), [120, 60]);
  assert.equal(calls.draws - before.draws, 60);
  assert.equal(calls.tracking - before.tracking, 60);
  assert.equal(calls.ticks - before.ticks, 120);
  assert.equal(calls.ui - before.ui, 120);
  assert.equal(run.log().end, 240);
  assert.equal(render.frames, 240);
  assert.deepEqual(
    moments.slice(-60).map((tick, i) => tick - 2 * i),
    Array(60).fill(moments.at(-60)),
  );
});

void test('phones keep 45, 60 and 90 Hz, halve 144 Hz, and a desktop keeps every high-refresh frame', async (t) => {
  const phone = await show(t);
  for (const hz of [45, 60, 90])
    assert.deepEqual(phone.playSecond(hz), [hz, hz]);
  phone.playSecond(144);
  assert.deepEqual(phone.playSecond(144), [144, 72]);
  phone.playSecond(120);
  assert.deepEqual(phone.playSecond(120), [120, 60]);
  assert.deepEqual(phone.playSecond(90), [90, 90]);
  assert.deepEqual(phone.playSecond(60), [60, 60]);
  const desktop = await show(t, false);
  assert.deepEqual(desktop.playSecond(120), [120, 120]);
  assert.deepEqual(desktop.playSecond(120), [120, 120]);
  for (const hz of [144, 165, 240])
    assert.deepEqual(desktop.playSecond(hz), [hz, hz]);
});

void test('Battery Saver halves a stable mobile 90 Hz display and releases it on the first uncapped callback', async (t) => {
  const phone = await show(t);
  const powerSaving = signal(false);
  Object.assign(phone.platform, { powerSaving });
  assert.deepEqual(phone.playSecond(90), [90, 90]);
  powerSaving.set(true);
  phone.playSecond(90);
  const prior = { ...phone.calls };
  assert.deepEqual(phone.playSecond(90), [90, 45]);
  assert.deepEqual(
    [
      phone.calls.ticks - prior.ticks,
      phone.calls.tracking - prior.tracking,
      phone.calls.ui - prior.ui,
    ],
    [120, 45, 90],
  );
  assert.deepEqual(phone.playSecond(60), [60, 60]);
  phone.playSecond(120);
  assert.deepEqual(phone.playSecond(120), [120, 60]);
  phone.playSecond(90);
  assert.deepEqual(phone.playSecond(90), [90, 45]);
  powerSaving.set(false);
  assert.deepEqual(phone.playSecond(90), [90, 90]);
});

void test('a battery-limited 90 Hz phone preserves both stamps, the UI and the full replay at evenly spaced draws', async (t) => {
  const phone = await show(t);
  const computer = await show(t, false);
  for (const view of [phone, computer]) {
    Object.assign(view.platform, { powerSaving: signal(true) });
    view.playSecond(90);
    const at = view.platform.frames.ms;
    const before = view.render.draws;
    const slots: number[] = [];
    view.platform.press('L', at + 1);
    view.platform.press('R', at + 3);
    for (let i = 1; i <= 90; i++) {
      const n = view.render.draws;
      view.platform.frame(at + Math.round((i * 1000) / 90));
      if (n !== view.render.draws) slots.push(i);
      if (i === 1)
        assert.deepEqual(view.run.log().inputs, [
          [121, 'L'],
          [121, 'R'],
        ]);
    }
    const step = view === phone ? 2 : 1;
    assert.equal(view.render.draws - before, 90 / step);
    assert.deepEqual(
      slots.slice(1).map((n, i) => n - (slots[i] ?? 0)),
      Array(90 / step - 1).fill(step),
    );
  }
  assert.deepEqual(phone.run.log(), computer.run.log());
  assert.deepEqual(phone.run.ui.get(), computer.run.ui.get());
});

void test('a saving phone does not mistake a short burst, a missed frame or a pause for a new 90 Hz cadence', async (t) => {
  const { platform, render, playSecond, run } = await show(t);
  const powerSaving = signal(true);
  Object.assign(platform, { powerSaving });
  for (const hz of [45, 60]) assert.deepEqual(playSecond(hz), [hz, hz]);
  playSecond(144);
  assert.deepEqual(playSecond(144), [144, 48]);
  playSecond(90);
  const at = platform.frames.ms;
  const draws = render.draws;
  for (const i of [2, 3, 4]) platform.frame(at + (i * 1000) / 90);
  assert.equal(render.draws - draws, 2);
  run.pause();
  platform.frame(at + 300);
  run.resume();
  const previous = render.draws;
  for (let i = 1; i <= 10; i++) platform.frame(at + 300 + (i * 1000) / 90);
  assert.equal(render.draws - previous, 10);
  assert.deepEqual(playSecond(60), [60, 60]);
  playSecond(90);
  for (let i = 0; i < 8; i++) assert.deepEqual(playSecond(90), [90, 45]);
  assert.equal(render.quality.get(), 0);
});

void test('two thumb presses on a deferred callback land on the original tick with the same input log and checks as desktop', async (t) => {
  const mobile = await show(t);
  const desktop = await show(t, false);
  for (const view of [mobile, desktop]) {
    view.playSecond(120);
    view.step();
    const at = view.platform.frames.ms;
    const tracked = view.calls.tracking;
    view.platform.press('L', at + 2);
    view.platform.press('R', at + 3);
    view.step();
    assert.deepEqual(view.run.log().inputs, [
      [122, 'L'],
      [122, 'R'],
    ]);
    assert.equal(view.calls.tracking - tracked, view === mobile ? 1 : 0);
    view.step();
    view.playSecond(120);
  }
  assert.deepEqual(mobile.run.log(), desktop.run.log());
  assert.deepEqual(mobile.run.ui.get(), desktop.run.ui.get());
});

void test('a missed callback draws immediately then keeps even slots while resize and explicit invalidation still paint', async (t) => {
  const { playSecond, render, step, platform, calls } = await show(t);
  playSecond(120);
  step();
  const start = render.draws;
  step(2);
  assert.equal(render.draws, start + 1);
  step();
  assert.equal(render.draws, start + 1);
  step();
  assert.equal(render.draws, start + 2);
  const before = calls.draws;
  platform.resize({ width: 812, height: 375 });
  step();
  assert.equal(render.view?.width, 812);
  assert.equal(calls.draws, before + 1);
  assert.equal(render.draws, start + 3);
  render.invalidate();
  step();
  assert.equal(render.draws, start + 4);
  assert.equal(calls.draws, before + 1);
});

void test('pausing flushes one undrawn mobile tick, resume and Again paint right away, and held frames paint every seek', async (t) => {
  const { playSecond, run, platform, step, render } = await show(t);
  playSecond(120);
  step();
  const start = render.draws;
  step();
  assert.equal(render.draws, start);
  run.pause();
  step();
  step();
  assert.equal(render.draws, start + 1);
  run.resume();
  step();
  assert.equal(render.draws, start + 2);
  platform.frames.holding = true;
  assert.deepEqual(playSecond(120), [120, 120]);
  platform.frames.holding = false;
  playSecond(120);
  assert.deepEqual(playSecond(120), [120, 60]);
  run.restart(OPTIONS);
  await settled(run);
  const at = render.draws;
  step();
  assert.equal(render.draws, at + 1);
});

void test('a covered mobile stage keeps receiving reveal checks and presents immediately when uncovered', async (t) => {
  const { playSecond, calls, render, step } = await show(t);
  playSecond(120);
  calls.covered = true;
  step();
  step();
  assert.deepEqual(playSecond(120), [120, 0]);
  calls.covered = false;
  const at = render.draws;
  step();
  assert.equal(render.draws, at + 1);
});

void test('legacy motion includes the skipped callback and still clamps the first long draw at 50 ms', async (t) => {
  const { host, platform } = rig({ deviceClass: 'mobile' });
  t.after(() => host.dispose());
  const deltas: number[] = [];
  const steps: number[] = [];
  const run = host.start(
    game([], {
      scene: () => [
        legacyPresenter<MetronomeTypes>('props', {
          update(_, dt, f) {
            steps.push(f.tick);
            deltas.push(Math.round(dt * 120));
          },
          dispose() {},
        }),
      ],
    }),
    OPTIONS,
  );
  await settled(run);
  play(platform, 120, 2000);
  // A page timestamp can land a fraction of a microsecond before a tick.
  // Compare to the actual stepped ticks, independent of the display alpha.
  const end = steps.slice(-31);
  assert.deepEqual(
    deltas.slice(-30),
    end.slice(1).map((tick, i) => tick - (end[i] ?? 0)),
  );
  // A legacy presenter also receives the level's initial tick zero.
  platform.frame(2000 + SLOT);
  assert.equal(
    deltas.reduce((a, b) => a + b, 0),
    run.log().end + 1,
  );
  platform.frame(2080);
  assert.equal(deltas.at(-1), 6);
});

void test('the final hit on a normally deferred callback paints before the result even on a 120 Hz phone', async (t) => {
  const { host, platform, render } = rig({ deviceClass: 'mobile' });
  t.after(() => host.dispose());
  let painted = 0;
  const run = host.start(
    game([], {
      scene: () => [
        {
          name: 'final',
          frame(_, f) {
            painted = f.tick;
          },
          dispose() {},
        },
      ],
    }),
    OPTIONS,
  );
  await settled(run);
  const taps = metronomeTaps(OPTIONS);
  play(
    platform,
    120,
    4999,
    taps.map(([at, lane]) => [1000 + at * 1000, lane]),
  );
  const final = taps.at(-1);
  if (!final) assert.fail('Missing final hit');
  platform.press(final[1], 5000);
  const before = render.draws;
  assert.equal(run.status.get().kind, 'running');
  assert.equal(painted, run.log().end);
  platform.frame(5000);
  assert.equal(run.status.get().kind, 'ended');
  assert.equal(painted, 480);
  assert.deepEqual(run.ui.get(), { hits: 8, misses: 0, left: 0 });
  assert.equal(render.draws, before + 1);
});

void test('a phone charges a missed half-rate slot to quality but leaves native 30 Hz and steady 45 Hz alone', async (t) => {
  for (const hz of [30, 45, 60, 120]) {
    const { playSecond, render } = await show(t);
    if (hz === 30) playSecond(120);
    for (let s = 0; s < 8; s++) playSecond(hz);
    assert.equal(render.quality.get(), hz === 30 ? 1 : 0);
  }
  const native = await show(t);
  for (let s = 0; s < 10; s++) native.playSecond(30);
  assert.equal(native.render.quality.get(), 0);
});

void test('a 120 Hz phone with whole millisecond stamps presents alternating callbacks and long gaps reset the detector', async (t) => {
  const { platform, render } = await show(t);
  const frames = (from: number, to: number) => {
    for (let n = from; n <= to; n++)
      platform.frame(1000 + Math.round(n * SLOT));
  };
  frames(1, 120);
  const before = render.draws;
  frames(121, 240);
  assert.equal(render.draws - before, 60);
  frames(275, 286);
  assert.equal(render.draws - before, 72);
});
