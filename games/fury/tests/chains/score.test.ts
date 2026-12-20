import assert from 'node:assert/strict';
import test from 'node:test';
import { BUTTON_POP } from '../../src/audio/ids';
import { STEP } from '../../src/sim/tuning';
import { bootContact, liveCommand } from '../moves/fixture';

const { boot, hit, dead, at } = bootContact;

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
    frames.ms += 750;
    step(start + 90);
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
    step(start + 91);
    step(start + 92);
    const wakes = context.started.slice(before);
    assert.equal(wakes[0]?.buffer, pop);
    assert.equal(wakes[1]?.buffer, clincher);
    assert.equal(wakes[2]?.buffer, blood);
    assert.deepEqual(
      wakes.slice(1).map((n) => Math.round(((n.startAt ?? -1) - now) / STEP)),
      [88, 106],
    );
    frames.ms += 88 * STEP * 1000;
    step(start + 179, hit, dead);
    assert.equal(part('defendant 1').visible, true);
    assert.equal(context.started.length, before + 3);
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
  assert.equal(engine.cancel(), 2);
  audio.music.hold();
  await engine.device.resume();
  await pause;
  await context.settle();
  frames.ms += 500;
  step(279, hit, dead);
  assert.equal(part('defendant 1').visible, true);
  assert.deepEqual(
    context.started
      .slice(4)
      .map((n) => Math.round(((n.startAt ?? -1) - context.currentTime) / STEP)),
    [0, 18],
  );
  assert.equal(
    context.started[4]?.buffer,
    engine.sounds.buffer('fury-clincher'),
  );
  s.phase = 'clear';
  audio.music.hold();
  step(280);
  audio.music.cue(null, 1, s.time);
  step(281);
  assert.equal(context.started.length, 6);
  assert.equal(context.started[5]?.stopAt, context.currentTime);
});

void test('a display stall spanning the boot hit rebooks only the pending exit after a play-on rebase', async (t) => {
  const { engine, context, frames, step } = await liveCommand(t, at);
  step(100, boot);
  frames.ms += 150 * STEP * 1000;
  step(250);
  frames.ms += 300;
  assert.equal(engine.cancel(), 1);
  frames.ms += STEP * 1000;
  const now = context.currentTime;
  step(251);
  step(279, hit, dead);
  assert.equal(context.started.length, 5);
  assert.equal(context.started[2]?.stopAt, null);
  assert.equal(context.started[4]?.buffer, engine.sounds.buffer('blood-bag'));
  assert.equal(
    Math.round(((context.started[4]?.startAt ?? 0) - now) / STEP),
    46,
  );
});

void test('a stopped score reclaims only future notes under SPECIAL and leaves none after death or skip', async (t) => {
  const { engine, context, step, show, s } = await liveCommand(t, at);
  step(100, boot);
  engine.stop();
  step(101, { type: 'special', stage: 'fire', id: 'copter' });
  assert.equal(context.started.length, 7);
  assert.deepEqual(
    context.started.slice(4).map((n) => n.buffer),
    context.started.slice(1, 4).map((n) => n.buffer),
  );
  step(150);
  assert.equal(context.started.length, 7);
  step(200, boot);
  engine.cancel();
  s.phase = 'dead';
  step(201);
  s.phase = 'wave';
  step(300, boot);
  engine.stop();
  show.dispose();
  step(301);
  assert.equal(context.started.length, 15);
  assert.equal(context.started.filter((v) => v.stopAt === null).length, 0);
});
