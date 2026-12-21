import assert from 'node:assert/strict';
import test from 'node:test';
import { BUTTON_POP } from '../../src/audio/ids';
import { STEP } from '../../src/sim/tuning';
import { bootContact, liveCommand } from '../moves/fixture';

const { boot, hit, dead, at } = bootContact;

void test('the boot cracks empty pavement but only a killing blow peels one wet splat from a crowd', async (t) => {
  const { engine, context, frames, step } = await liveCommand(t, at);
  const blood = engine.sounds.buffer('blood-bag');
  const splats = () => context.started.filter((n) => n.buffer === blood);
  const boss = { ...hit, kind: 'boss' } as const;
  const base = frames.ms;
  for (const start of [0, 300, 600]) {
    frames.ms = base + start * STEP * 1000;
    step(start, boot);
    assert.equal(splats().length, 0);
    frames.ms += 172 * STEP * 1000;
    step(start + 172);
    assert.equal(
      context.started.at(-1)?.buffer,
      engine.sounds.buffer('fury-clincher'),
    );
    frames.ms += 7 * STEP * 1000;
    const strike = start + 179;
    if (start === 0) step(strike);
    if (start === 300) step(strike, boss);
    if (start === 600) {
      const next = { ...hit, uid: 43, footwork: { ...hit.footwork, order: 1 } };
      const last = { ...hit, uid: 44, footwork: { ...hit.footwork, order: 2 } };
      step(strike, boss, next, { ...dead, uid: 43 }, last, {
        ...dead,
        uid: 44,
      });
    }
    frames.ms += 18 * STEP * 1000;
    step(start + 197);
    assert.equal(splats().length, start === 600 ? 1 : 0);
    step(start + 295);
  }
  assert.equal(Math.round((splats()[0]?.startAt ?? -1) / STEP), 797);
});

void test('the first plunger strike hits armor dry and a crowded second strike sounds its real casualty only once', async (t) => {
  const { engine, context, frames, step } = await liveCommand(t, at);
  const mark = { code: 'LRLLX.LL', side: -1 } as const;
  const guard = {
    ...hit,
    kind: 'boss',
    footwork: { ...mark, strike: 0, order: 0 },
  } as const;
  step(0, { ...boot, footwork: mark });
  frames.ms += 65 * STEP * 1000;
  step(65, guard);
  assert.deepEqual(
    context.started.map((n) => n.buffer),
    [
      engine.sounds.buffer('vacuum-pack'),
      engine.sounds.buffer('court-clobber'),
    ],
  );
  frames.ms += 120 * STEP * 1000;
  const first = { ...hit, uid: 43, footwork: { ...mark, strike: 1, order: 0 } };
  const second = {
    ...hit,
    uid: 44,
    footwork: { ...mark, strike: 1, order: 1 },
  };
  step(185, first, second, { ...dead, uid: 44 });
  assert.equal(context.started[2]?.buffer, engine.sounds.buffer('blood-bag'));
  assert.deepEqual(
    context.started.map((n) => Math.round((n.startAt ?? -1) / STEP)),
    [0, 65, 185],
  );
});

void test('simultaneous blows award the tank to its killer and travel retires both scores before the next level', async (t) => {
  const { context, frames, step, s, engine, show } = await liveCommand(t, at);
  const mark = { code: 'LLRR.LL', side: 1 } as const;
  const strike = { ...hit, footwork: { ...mark, strike: 1, order: 0 } };
  step(0, boot);
  frames.ms += 12 * STEP * 1000;
  step(12, { ...boot, footwork: mark });
  frames.ms += 160 * STEP * 1000;
  step(172);
  frames.ms += 7 * STEP * 1000;
  step(179, hit, strike, dead);
  assert.equal(
    context.started.filter(
      (n) => n.buffer === engine.sounds.buffer('blood-bag'),
    ).length,
    0,
  );
  const plink = context.started.at(-1);
  assert.equal(plink?.buffer, engine.sounds.buffer('tooth-plink'));
  assert.equal(Math.round((plink?.startAt ?? -1) / STEP), 199);
  s.phase = 'travel';
  step(180);
  assert.equal(show.onStage, false);
  assert.equal(plink?.stopAt, context.currentTime);
  const before = context.started.length;
  s.phase = 'wave';
  step(181);
  step(199);
  assert.equal(context.started.length, before);
  assert.equal(engine.cancel(), 0);
});

void test('pausing for a click or a long break restores the boot impact only when the fight advances', async (t) => {
  const { engine, audio, context, frames, part, step, s, show } =
    await liveCommand(t, at);
  await audio.load([BUTTON_POP]);
  const clincher = engine.sounds.buffer('fury-clincher');
  const blood = engine.sounds.buffer('blood-bag');
  const pop = engine.sounds.buffer(BUTTON_POP);
  for (const [start, holdMs] of [
    [100, 25],
    [700, 6500],
  ] as const) {
    step(start, boot);
    frames.ms += 170 * STEP * 1000;
    step(start + 170);
    const queued = context.started.at(-1);
    assert.equal(queued?.buffer, clincher);
    const paused = engine.device.suspend();
    audio.menu.press();
    await paused;
    await context.settle();
    assert.equal(engine.device.state, 'running');
    assert.equal(context.started.at(-1)?.buffer, pop);
    const before = context.started.length;
    frames.ms += holdMs;
    show.pose(s, s.time);
    assert.equal(context.started.length, before);
    audio.menu.press();
    await context.settle();
    frames.ms += STEP * 1000;
    const now = context.currentTime;
    step(start + 171);
    step(start + 172);
    const wakes = context.started.slice(before);
    assert.equal(wakes.length, 2);
    assert.equal(wakes[0]?.buffer, pop);
    assert.equal(wakes[1]?.buffer, clincher);
    assert.equal(Math.round(((wakes[1]?.startAt ?? -1) - now) / STEP), 8);
    frames.ms += 8 * STEP * 1000;
    step(start + 179, hit, dead);
    assert.equal(part('defendant 1').visible, true);
    assert.equal(context.started.length, before + 3);
    const splat = context.started.at(-1);
    assert.equal(splat?.buffer, blood);
    assert.equal(Math.round(((splat?.startAt ?? -1) - now) / STEP), 26);
    step(start + 300);
  }
});

void test('a pause and cancellation on the tick before a queued hit keep it once and leave the final bell clear', async (t) => {
  const { engine, context, frames, part, step, s, audio } = await liveCommand(
    t,
    at,
  );
  s.phase = 'boss';
  step(100, boot);
  frames.ms += 178 * STEP * 1000;
  step(278);
  const pause = engine.device.suspend();
  assert.equal(engine.cancel(), 1);
  audio.music.hold();
  await engine.device.resume();
  await pause;
  await context.settle();
  frames.ms += 500;
  step(279, hit, dead);
  assert.equal(part('defendant 1').visible, true);
  const notes = context.started
    .slice(2)
    .sort((a, b) => (a.startAt ?? 0) - (b.startAt ?? 0));
  assert.deepEqual(
    notes.map((n) =>
      Math.round(((n.startAt ?? -1) - context.currentTime) / STEP),
    ),
    [0, 18],
  );
  assert.equal(notes[0]?.buffer, engine.sounds.buffer('fury-clincher'));
  assert.equal(notes[1]?.buffer, engine.sounds.buffer('blood-bag'));
  s.phase = 'clear';
  audio.music.hold();
  step(280);
  audio.music.cue(null, 1, s.time);
  step(281);
  assert.equal(context.started.length, 4);
  assert.equal(notes[1]?.stopAt, context.currentTime);
});

void test('a display stall spanning the boot hit rebooks only the pending exit after a play-on rebase', async (t) => {
  const { engine, context, frames, step } = await liveCommand(t, at);
  step(100, boot);
  frames.ms += 170 * STEP * 1000;
  step(270);
  frames.ms += 300;
  assert.equal(engine.cancel(), 0);
  frames.ms += STEP * 1000;
  step(271);
  assert.equal(context.started.length, 2);
  assert.equal(context.started[1]?.stopAt, null);
  frames.ms += 8 * STEP * 1000;
  step(279, hit, dead);
  assert.equal(context.started[2]?.buffer, engine.sounds.buffer('blood-bag'));
  frames.ms += 3 * STEP * 1000;
  step(282);
  assert.equal(engine.cancel(), 1);
  assert.equal(context.started[2]?.stopAt, context.currentTime);
  frames.ms += 300;
  const now = context.currentTime;
  step(283);
  step(284);
  assert.equal(context.started.length, 4);
  assert.equal(context.started[3]?.buffer, engine.sounds.buffer('blood-bag'));
  assert.equal(
    Math.round(((context.started[3]?.startAt ?? 0) - now) / STEP),
    14,
  );
});

void test('a stopped score reclaims only future notes under SPECIAL and leaves none after death or skip', async (t) => {
  const { engine, context, frames, step, show, s } = await liveCommand(t, at);
  step(100, boot);
  frames.ms += 55 * STEP * 1000;
  step(155);
  engine.stop();
  frames.ms += STEP * 1000;
  step(156, { type: 'special', stage: 'fire', id: 'copter' });
  assert.equal(context.started.length, 3);
  assert.equal(
    context.started[2]?.buffer,
    engine.sounds.buffer('drop-whistle'),
  );
  assert.equal(context.started[2]?.buffer, context.started[1]?.buffer);
  step(157);
  assert.equal(context.started.length, 3);
  frames.ms += 114 * STEP * 1000;
  step(270);
  assert.equal(
    context.started[3]?.buffer,
    engine.sounds.buffer('fury-clincher'),
  );
  assert.equal(engine.cancel(), 1);
  s.phase = 'dead';
  step(271);
  s.phase = 'wave';
  step(300, boot);
  frames.ms += 55 * STEP * 1000;
  step(355);
  engine.stop();
  show.dispose();
  step(356);
  step(479, hit, dead);
  assert.equal(context.started.length, 6);
  assert.equal(context.started.filter((v) => v.stopAt === null).length, 0);
});
