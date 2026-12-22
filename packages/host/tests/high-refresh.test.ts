import assert from 'node:assert/strict';
import test from 'node:test';
import { signal } from '../../core/src/index.ts';
import { PresentationCadence } from '../src/cadence.ts';
import { game, MetronomeProbe, play, rig, settled } from './support/rig.ts';

const rates = [
  [90, 90, 45],
  [120, 60, 60],
  [144, 72, 48],
  [150, 75, 50],
  [160, 80, 160 / 3],
  [165, 82.5, 55],
  [180, 60, 60],
  [200, 200 / 3, 50],
  [240, 60, 60],
] as const;

void test('whole-ms and fractional display stamps give exact mobile spacing and stable governor targets', () => {
  for (const [hz, normal, saver] of rates) {
    for (const saving of [false, true]) {
      for (const round of [false, true]) {
        const cadence = new PresentationCadence();
        const target = saving ? saver : normal;
        const step = Math.round(hz / target);
        for (let i = 0; i <= 12 + 2 * hz; i++) {
          const ms = (i * 1000) / hz;
          const due = cadence.due(round ? Math.round(ms) : ms, false, saving);
          const detail = `${hz}Hz save=${saving} round=${round} i=${i}`;
          assert.equal(due, i <= 12 || (i - 12) % step === 0, detail);
          const known = i >= 12 && step > 1;
          assert.equal(cadence.hz, known ? target : undefined, detail);
        }
      }
    }
  }
});

void test('unsupported displays and alternating frame gaps stay native even under Battery Saver', () => {
  for (const hz of [45, 60, 75, 96, 100, 110, 132, 172, 300]) {
    const cadence = new PresentationCadence();
    for (let i = 0; i <= hz; i++)
      assert.equal(cadence.due((i * 1000) / hz, false, true), true);
    assert.equal(cadence.hz, undefined);
  }
  const cadence = new PresentationCadence();
  let ms = 0;
  for (let i = 0; i < 80; i++) {
    ms += 1000 / (i % 2 ? 144 : 165);
    assert.equal(cadence.due(ms, false, false), true);
  }
});

void test('a confirmed quarter-rate phone realigns after a missing callback, forced paint, reset and long gap', () => {
  const cadence = new PresentationCadence();
  const frame = (slot: number, force = false) =>
    cadence.due((slot * 1000) / 240, force, false);
  for (let i = 0; i <= 12; i++) assert.equal(frame(i), true);
  assert.deepEqual([frame(13), frame(14), frame(16)], [false, false, true]);
  assert.equal(cadence.hz, 60);
  assert.equal(frame(17), false);
  assert.equal(frame(18, true), true);
  assert.deepEqual(
    [frame(19), frame(20), frame(21), frame(22)],
    [false, false, false, true],
  );
  assert.equal(frame(83), true);
  assert.equal(cadence.hz, undefined);
  for (let i = 84; i <= 95; i++) assert.equal(frame(i), true);
  assert.equal(frame(96), false);
  cadence.reset();
  assert.equal(frame(97), true);
  assert.equal(cadence.hz, undefined);
});

void test('nearby refresh rates, a sustained halving and power changes cannot keep the old divisor', () => {
  const cadence = new PresentationCadence();
  let ms = 0;
  for (const [hz, saving, expected] of [
    [144, false, 72],
    [165, false, 82.5],
    [165, true, 55],
    [144, true, 48],
    [180, false, 60],
    [90, false, undefined],
    [240, true, 60],
    [120, true, 60],
    [60, false, 60],
  ] as const) {
    const at = ms;
    let counted = 0;
    for (let n = 1; n <= 48; n++) {
      ms = at + (n * 1000) / hz;
      if (cadence.due(ms, false, saving) && n > 24) counted++;
    }
    assert.equal(cadence.hz, expected);
    assert.equal(counted, (24 * (expected ?? hz)) / hz);
  }
});

async function running(hz: number, step: number) {
  const { host, platform, render } = rig({
    deviceClass: step === 1 ? 'desktop' : 'mobile',
  });
  try {
    Object.assign(platform, { powerSaving: signal(true) });
    let between = 0;
    const probe = Object.assign(new MetronomeProbe('meter'), {
      between() {
        between++;
      },
    });
    const run = host.start(game([probe]), { seed: 7, level: 2 });
    await settled(run);
    play(platform, hz, 2000);
    const { frames, draws } = render;
    const { length } = probe.journal;
    const tracked = between;
    platform.press('L', 2001);
    platform.press('R', 2003);
    play(platform, hz, 4000);
    const ticks = probe.journal.slice(length).filter((p) => p.hook === 'tick');
    const paints = (2 * hz) / step;
    assert.deepEqual(
      [render.frames - frames, render.draws - draws, between - tracked],
      [2 * hz, paints, 2 * hz - paints],
    );
    assert.equal(ticks.length, 240);
    assert.deepEqual(run.log().inputs, [
      [121, 'L'],
      [121, 'R'],
    ]);
    return { log: run.log(), ui: run.ui.get() };
  } finally {
    host.dispose();
  }
}

void test('third and quarter rate rendering retain both thumb stamps, upload passes and the complete desktop replay', async () => {
  for (const [hz, step] of [
    [144, 3],
    [165, 3],
    [240, 4],
  ] as const)
    assert.deepEqual(await running(hz, step), await running(hz, 1));
});
