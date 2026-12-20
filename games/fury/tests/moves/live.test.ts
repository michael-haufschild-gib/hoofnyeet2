import assert from 'node:assert/strict';
import test from 'node:test';
import { liveCommand } from './fixture';
import { BUTTON_POP } from '../../src/audio/ids';
import { STEP } from '../../src/sim/tuning';
import {
  expireSpecial,
  fireSpecial,
  specialEndTick,
} from '../../src/sim/combat/special';
import { Banner } from '../../src/view/banner';
import { letteringCanvas, posterLines } from '../support/lettering';
import { pressLane } from '../../src/view/headliners/press';
import { bankedAttack } from '../../src/view/specials/bank';
import { BeltGravity } from '../../src/view/controls/gravity';
import { marchingSheep } from '../combat/entrants';
import { bossBout } from '../combat/late-cast';
import { knockoutScreen } from '../interval/knockout';

const first = { code: 'LLRR.LLR', side: -1 } as const;
const boot = {
  type: 'special',
  stage: 'fire',
  id: 'orbital',
  footwork: first,
} as const;
const victim = {
  uid: 42,
  x: -200,
  y: 8,
  side: -1,
  kind: 'grunt',
  grade: 'good',
} as const;
const hit = {
  ...victim,
  type: 'hit',
  source: 'special',
  footwork: { ...first, strike: 0, order: 0 },
} as const;
const dead = {
  ...victim,
  type: 'kill',
  cause: 'special',
  actor: 'sheep',
  chain: 1,
  points: 40,
} as const;
const at = { x: -155, y: -56, h: 76 };

void test('the barbecue keeps queued headlines off its last rib after protection ends and frees the sky at exit', async (t) => {
  letteringCanvas(t);
  const { s, step, stage, show } = await liveCommand(t, at);
  const banner = new Banner();
  t.after(() => banner.view.destroy({ children: true }));
  banner.performance = show;
  const mark = { code: 'LRXLL.RX', side: -1 } as const;
  marchingSheep(s, 5, -1);
  fireSpecial(s, 0, mark);
  const move = s.meter.special;
  if (!move) assert.fail('Missing barbecue');
  step(0, ...s.events);
  step(251, { ...hit, footwork: { ...mark, strike: 0, order: 0 } }, dead);
  step(specialEndTick(move));
  expireSpecial(s);
  assert.equal(s.meter.guard?.footwork?.code, mark.code);
  banner.queue({ title: 'MADNESS ×9', span: 1.5 });
  step(251 + 145);
  expireSpecial(s);
  assert.equal(s.meter.guard, undefined);
  banner.update(s, stage.layout, STEP);
  assert.equal(banner.speaking, false);
  step(251 + 211);
  banner.update(s, stage.layout, STEP);
  assert.equal(posterLines(banner.view.children)[0]?.text, 'MADNESS ×9');
  assert.equal(banner.speaking, true);
});

void test('a live Boot of Justice samples the lit attacker once and keeps its kidney gag past the last hit', async (t) => {
  const { stage, part, step, context } = await liveCommand(t, at);
  step(200, boot);
  assert.equal(
    stage.screen.getChildIndex(part('Power moves')),
    stage.screen.getChildIndex(stage.overhead) + 1,
  );
  assert.deepEqual(
    context.started.map((n) => n.startAt),
    [0, 62 * STEP, 179 * STEP, 197 * STEP],
  );
  stage.world.rotation = 0.08;
  const expected = stage.world.toGlobal(at);
  step(379, hit, dead);
  const body = part('defendant 1');
  assert.equal(body.visible, true);
  const center = body.getGlobalPosition();
  assert.ok(Math.abs(center.x - expected.x) < 0.01);
  assert.ok(Math.abs(center.y - expected.y) < 0.01);
  step(446);
  assert.equal(part('kidney 1').visible, true);
  step(488);
  assert.equal(part('Power moves').visible, false);
});

void test('live commands never borrow a surviving boss or set off the waiting laser or a delayed recording on death', async (t) => {
  const { s, part, step, context } = await liveCommand(t, at);
  s.meter.special = {
    id: 'orbital',
    footwork: first,
    startTick: 200,
    atHit: 3,
    caught: [],
  };
  step(200, boot);
  assert.equal(bankedAttack(s), undefined);
  step(379, { ...hit, kind: 'boss' });
  assert.equal(part('defendant 1').visible, false);
  assert.equal(part('contact 1').visible, true);
  s.phase = 'dead';
  step(380);
  assert.equal(part('Power moves').visible, false);
  assert.equal(
    context.started.filter((voice) => voice.stopAt === null).length,
    0,
  );
  s.meter.special = { id: 'orbital', startTick: 400, atHit: 4, caught: [] };
  assert.equal(bankedAttack(s)?.id, 'orbital');
});

void test('an ordinary SPECIAL supersedes a live performance before its next strike', async (t) => {
  const { step, context, part, show, stage } = await liveCommand(t, at);
  step(500, boot);
  step(506, { type: 'special', stage: 'ready', id: 'copter' });
  assert.equal(part('Power moves').visible, true);
  step(520, { type: 'special', stage: 'fire', id: 'copter' });
  assert.equal(part('Power moves').visible, false);
  assert.equal(context.started.at(-1)?.stopAt, 0);
  show.dispose();
  assert.equal(stage.screen.getChildByLabel('Power moves'), null);
});

void test('a command crossing the Yolk Belt flip catches an inverted attacker at full height and carries the body up with the set', async (t) => {
  const { stage, part, step } = await liveCommand(t, at);
  stage.frame(0, 0);
  step(0, boot);
  stage.layout.roof = 108;
  stage.frame(0, 0);
  step(70);
  step(179, hit, dead);
  const body = part('defendant 1');
  const center = body.getGlobalPosition();
  const { cx, zoom } = stage.layout;
  assert.ok(Math.abs(center.x - (cx + at.x * zoom)) < 0.01);
  assert.ok(Math.abs(center.y - (108 - at.y * zoom)) < 0.01);
  assert.ok(body.getGlobalTransform().d < 0);
  stage.layout.roof = 90;
  stage.frame(0, 0);
  step(179);
  assert.ok(Math.abs(body.getGlobalPosition().y - (90 - at.y * zoom)) < 0.01);
});

void test('a victim already under the boot stays attached as a notched ceiling widens the camera and the phone turns', async (t) => {
  const { stage, part, step } = await liveCommand(t, at);
  const { s } = bossBout(28);
  const gravity = new BeltGravity('full');
  const narrow = knockoutScreen(568, 320);
  narrow.safe.bottom = 21;
  stage.resize(narrow);
  stage.frame(0, 0);
  step(0, boot);
  step(179, hit, dead);
  const body = part('defendant 1');
  const inspect = () => {
    gravity.place(stage.layout, s);
    stage.frame(0, 0);
    step(179);
    const expected = stage.world.toGlobal(at);
    const actual = body.getGlobalPosition();
    assert.ok(Math.abs(actual.x - expected.x) < 0.01);
    assert.ok(Math.abs(actual.y - expected.y) < 0.01);
  };
  inspect();
  stage.resize(knockoutScreen(320, 568));
  inspect();
  stage.resize(narrow);
  inspect();
});

void test('a winning boot peels to its own side during the portrait press while the floor stays planted', async (t) => {
  const { stage, s, part, step } = await liveCommand(t, at);
  for (const side of [-1, 1] as const) {
    s.phase = 'boss';
    step(200, { ...boot, footwork: { ...first, side } });
    step(379);
    const floor = part('floor cracks').getGlobalPosition();
    s.meter.guard = { atHit: 12, untilTick: 499, footwork: { ...first, side } };
    stage.closeUp(0, -148, 36, pressLane(s));
    assert.equal(stage.pressCorner, side);
    s.phase = 'clear';
    s.since = s.time;
    step(433);
    const sole = part('rubber sole').getGlobalPosition();
    assert.ok((sole.x - 160) * side > 78);
    assert.ok(sole.y < 130);
    for (const label of ['kidney 1', 'kidney 2']) {
      const organ = part(label);
      const { x, y } = organ.getGlobalPosition();
      assert.ok(organ.visible && x > 0 && x < 320 && y < 150);
      assert.ok((x - 160) * side > 35);
    }
    assert.deepEqual(part('floor cracks').getGlobalPosition(), floor);
    step(483);
    assert.equal(part('Power moves').visible, false);
  }
});

void test('a confirmed command kill borrows the factory planet or lamb and keeps the visiting Baron on the following bill', async (t) => {
  const { s, step, part, show, art } = await liveCommand(t, at);
  for (const stop of [25, 26]) {
    s.stop = stop;
    s.phase = 'boss';
    await art.prepareStop(s.route, s.stop);
    for (const actor of ['sugar', 'boiledOrb'] as const) {
      const kind = actor === 'sugar' ? 'boss' : 'shot';
      step(200, boot);
      step(379, { ...hit, kind }, { ...dead, actor, kind });
      const face = part('defendant 1');
      const expected =
        stop === 26
          ? art.actor(actor)
          : actor === 'sugar'
            ? art.cutout('orbital', 12)
            : art.cutout('paddock', 3);
      assert.equal(face.visible, true);
      assert.ok(
        'texture' in face && face.texture === expected,
        actor + ' at ' + stop,
      );
      show.stop();
    }
  }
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

void test('an interrupted performance leaves no queued exit behind after death, supersession or skip', async (t) => {
  const { engine, context, step, show, s } = await liveCommand(t, at);
  step(100, boot);
  engine.stop();
  step(101, { type: 'special', stage: 'fire', id: 'copter' });
  step(150);
  step(200, boot);
  engine.cancel();
  s.phase = 'dead';
  step(201);
  s.phase = 'wave';
  step(300, boot);
  engine.stop();
  show.dispose();
  step(301);
  assert.equal(context.started.length, 12);
});
