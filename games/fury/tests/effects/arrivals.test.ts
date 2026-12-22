import assert from 'node:assert/strict';
import test, { before, type TestContext } from 'node:test';
import { random } from '../../../../packages/core/src/index';
import { FURY_CUES } from '../../src/audio/cues';
import { flipOver, placeEnemy } from '../../src/sim/combat/paths';
import { standardRoute, WAVES } from '../../src/sim/content/realms';
import { createFury, stepFury } from '../../src/sim/sim';
import { resolveTap } from '../../src/sim/combat/kick';
import { chargedDrive } from '../../src/sim/combat/missiles';
import { STEP, STRIKE } from '../../src/sim/tuning';
import type { FuryState, Side } from '../../src/sim/types/types';
import { Litter } from '../../src/view/arena/litter';
import { FuryArt } from '../../src/view/art';
import { Banner } from '../../src/view/banner';
import { CastView } from '../../src/view/cast';
import { Incoming, Pads } from '../../src/view/pads';
import { fitLayout } from '../../src/view/stage';
import { TapeView } from '../../src/view/tape';
import { marchingSheep, playButtons } from '../combat/entrants';
import { armedLead, bossBout, bossLaunch } from '../combat/late-cast';
import { playFury, stepOnce } from '../support/fury-bot';
import { letteringCanvas } from '../support/lettering';
import { bookCompany } from '../../src/view/openers/booking';

before(() => bookCompany());

function stage(t: TestContext, art = new FuryArt()) {
  const layer = new Litter().view;
  const floor = new Litter().view;
  const cast = new CastView(layer, floor, art);
  t.after(() => {
    cast.clear();
    art.dispose();
    layer.destroy({ children: true });
    floor.destroy({ children: true });
  });
  return cast;
}

function pad(s: FuryState, side: Side, cast: CastView) {
  cast.update(s, s.time, 0, 290);
  const cue = new Incoming();
  cue.read(s, side, 290, cast);
  return cue;
}

function ahead(s: FuryState) {
  return FURY_CUES.ahead?.(s, 0, 1);
}

void test('the gold arrow singles out a clean drive on the free foot without cancelling a valid scuffed kick', (t) => {
  const cast = stage(t);
  const s = createFury({ seed: 11 });
  s.phase = 'wave';
  s.stop = 24;
  s.pony.scuffedUntil = { [-1]: 0.3 };
  for (const side of [-1, 1] as const) marchingSheep(s, 0, side);
  const tired = pad(s, -1, cast);
  assert.equal(tired.live, true);
  assert.equal(tired.loaded, false);
  assert.equal(pad(s, 1, cast).loaded, true);
  resolveTap(s, -1);
  resolveTap(s, 1);
  assert.equal(s.tally.hits, 2);
  assert.deepEqual(s.missiles.map(chargedDrive), [false, true]);
});

void test('the arrow stays plain for a newcomer, an early lunge, a whiff lock and the front VIP in a crowd', (t) => {
  const cast = stage(t);
  const s = createFury({ seed: 11 });
  s.phase = 'wave';
  marchingSheep(s, 0, -1);
  assert.equal(pad(s, -1, cast).loaded, false);
  s.stop = 6;
  s.meter.until = 2;
  marchingSheep(s, 0.28, 1);
  assert.equal(pad(s, 1, cast).live, true);
  assert.equal(pad(s, 1, cast).loaded, false);
  s.pony.locks[-1] = 0.2;
  assert.equal(pad(s, -1, cast).loaded, false);
  s.pony.locks[-1] = 0;
  assert.equal(pad(s, -1, cast).loaded, true);
  const vip = marchingSheep(s, -0.02, -1);
  vip.kind = 'vip';
  assert.equal(pad(s, -1, cast).loaded, false);
});

void test('a pig tossed from the right cues the left thumb and its sound at touchdown then lights up in catching range', (t) => {
  const cast = stage(t);
  const s = createFury({ seed: 11 });
  const pig = marchingSheep(s, 0.21, 1);
  pig.actor = 'biggles';
  pig.kind = 'pinata';
  flipOver(pig, 0, 0.75, STRIKE);
  assert.deepEqual(pad(s, 1, cast).times, []);
  assert.deepEqual(pad(s, -1, cast).times, [0.75]);
  assert.deepEqual(ahead(s), [
    { cue: 'arrival', atS: 0.75, key: 'arrival:1:750' },
  ]);
  s.time = 0.68;
  placeEnemy(pig, s.time);
  assert.equal(pad(s, -1, cast).live, true);
  assert.equal(pad(s, 1, cast).live, false);
});

void test('an airborne dodger and a waiting pitcher make no false click at their old beat', () => {
  const s = createFury({ seed: 11 });
  const buck = marchingSheep(s, 0.1, 1);
  buck.kind = 'dodger';
  flipOver(buck, 0, 0.5, 215);
  const chef = marchingSheep(s, 0.15, -1);
  chef.kind = 'thrower';
  chef.path = { type: 'hold', d: 240 };
  assert.deepEqual(ahead(s), []);
});

void test('a chicken pin gives no cue until the player gets a chance to kick it independently', (t) => {
  const cast = stage(t);
  const s = createFury({ seed: 11 });
  const pin = marchingSheep(s, 0.3, 1);
  pin.kind = 'pinata';
  pin.actor = 'pulletPin';
  const ball = marchingSheep(s, 0.06, 1);
  ball.kind = 'pinata';
  ball.actor = 'gutterBall';
  assert.deepEqual(pad(s, 1, cast).times, [0.06]);
  assert.deepEqual(ahead(s), [
    { cue: 'arrival', atS: 0.06, key: 'arrival:2:60' },
  ]);
  s.enemies.pop();
  assert.deepEqual(pad(s, 1, cast).times, [0.3]);
  assert.deepEqual(ahead(s), [
    { cue: 'arrival', atS: 0.3, key: 'arrival:1:300' },
  ]);
});

function lastWave(stop: number) {
  const s = createFury({ seed: 11, route: standardRoute() });
  s.stop = stop;
  s.phase = 'wave';
  s.wave = WAVES - 1;
  for (let tick = 0; tick < 60 && !s.enemies.length; tick++) stepFury(s);
  return s;
}

function offstage(t: TestContext, s: FuryState) {
  letteringCanvas(t);
  const art = new FuryArt();
  const cast = stage(t, art);
  const pads = new Pads(art, random(11));
  const tape = new TapeView();
  t.after(() => {
    pads.view.destroy({ children: true });
    pads.marks.destroy({ children: true, context: true });
    tape.view.destroy({ children: true });
  });
  const draw = (width: number, height: number, inset = 0, bottom = 0) => {
    const layout = fitLayout({
      width,
      height,
      dpr: 2,
      safe: { left: inset, right: inset, top: 0, bottom },
    });
    cast.update(s, s.time, STEP, layout.span);
    pads.update(s, layout, cast, STEP);
    tape.update(s, layout, STEP);
    const signs = pads.view.children.at(-1);
    if (!signs) throw new Error('Missing approach warnings');
    return { bounds: signs.getBounds(), layout };
  };
  return { cast, draw, tape, pads };
}

void test('the urgent offscreen arrow retires as the combine enters the screen and still warns of a trailing runner', (t) => {
  const s = lastWave(0);
  const { cast, draw } = offstage(t, s);
  const boss = s.enemies[0];
  if (!boss || boss.path.type !== 'arc') throw new Error('No opening arc');
  assert.equal(boss.actor, 'baler');
  assert.equal(boss.side, -1);
  const { at, span: seconds } = boss.path;
  const cue = new Incoming();
  function seek(progress: number, span: number) {
    const time = at + seconds * progress;
    while (s.time + STEP <= time) stepFury(s);
    cast.update(s, time, 0, span);
    cue.read(s, -1, span, cast);
    return cue.beyond;
  }
  assert.equal(seek(0, 290), 'urgent');
  assert.equal(seek(0.29, 290), 'clear');
  assert.ok(boss.d > 310);
  assert.ok((cast.where(boss.uid)?.x ?? -500) > -210);
  assert.equal(cue.live, false);
  assert.deepEqual(cue.times, []);
  assert.equal(seek(0.31, 420), 'clear');
  assert.equal(seek(0.32, 290), 'clear');
  const runner = marchingSheep(s, s.time + 2.6, -1);
  runner.kind = 'runner';
  assert.equal(seek(0.32, 290), 'urgent');
  const { bounds, layout } = draw(320, 568);
  assert.ok(bounds.minY > layout.ground && bounds.maxY < layout.pads.L.y);
  assert.ok(bounds.minX > 0 && bounds.maxX < 40);
  runner.kind = 'grunt';
  assert.equal(seek(0.32, 290), 'ordinary');
  runner.kind = 'vip';
  assert.equal(seek(0.32, 290), 'clear');
  assert.equal(draw(320, 568).bounds.width, 0);
});

void test('the left warning during the Pianomancer’s tomato pair clears the stage and the Jackhammer hint on small phones', (t) => {
  const resume = { ...createFury({ seed: 11 }).checkpoint, stop: 2 };
  const s = createFury({ seed: 11, resume });
  const { draw, tape } = offstage(t, s);
  playFury(
    s,
    () =>
      s.phase === 'boss' &&
      s.enemies.filter((e) => e.actor === 'tomato').length === 2,
    40,
  );
  assert.equal(s.phase, 'boss');
  for (const height of [480, 568]) {
    const { bounds, layout } = draw(320, height);
    const hint = tape.view.children[0];
    assert.equal(hint?.visible, true);
    assert.ok(bounds.minY > layout.ground);
    assert.ok(bounds.maxY < hint.getBounds().minY);
    assert.ok(bounds.minX > 0 && bounds.maxX < 40);
    assert.ok(bounds.width >= 20 && bounds.height >= 18);
  }
});

void test('the Widow and the Dove keep both flanks clear for trailing attackers when the player turns the phone', (t) => {
  const resume = { ...createFury({ seed: 11 }).checkpoint, stop: 21 };
  const s = createFury({ seed: 11, resume });
  const { draw } = offstage(t, s);
  playFury(
    s,
    () =>
      s.phase === 'boss' &&
      [-1, 1].every((side) =>
        s.enemies.some(
          (e) => e.kind !== 'boss' && e.side === side && e.d > 520,
        ),
      ),
    40,
  );
  assert.equal(s.phase, 'boss');
  for (const [w, h, inset, bottom] of [
    [320, 568],
    [568, 320, 44, 21],
    [390, 844],
  ] as const) {
    const { bounds, layout } = draw(w, h, inset, bottom);
    const { width, ground, pads, safe } = layout;
    assert.ok(bounds.minY > ground);
    assert.ok(bounds.maxY < pads.L.y + pads.L.h * 0.35);
    assert.ok(bounds.minX >= safe.left && bounds.minX < safe.left + 12);
    assert.ok(
      bounds.maxX <= width - safe.right &&
        bounds.maxX > width - safe.right - 12,
    );
  }
});

void test('the duo opens without a banner in landscape but a wounded guest gets a bar immediately', () => {
  const s = lastWave(8);
  const guest = s.enemies[1];
  if (!guest) throw new Error('No guest');
  assert.equal(guest.actor, 'turkey');
  const banner = new Banner();
  const layout = fitLayout({
    width: 568,
    height: 320,
    dpr: 2,
    safe: { left: 44, right: 44, top: 0, bottom: 21 },
  });
  banner.show({ title: 'TRUFFLOSAURUS REX', billing: 2, span: 2.6 });
  banner.update(s, layout, STEP);
  assert.equal(banner.speaking, false);
  assert.equal(banner.introducing, true);
  guest.hp--;
  banner.update(s, layout, 0);
  assert.equal(banner.introducing, false);
  assert.equal(banner.speaking, false);
  banner.view.destroy({ children: true });
});

void test('a cake past the beat warns the correct thumb for both a perfect return and a plain interception', (t) => {
  const cast = stage(t);
  for (const seed of [10, 11]) {
    for (const delay of [0.18, 0.3]) {
      const { s, host } = bossBout(1, seed);
      const shot = bossLaunch(s, host);
      while (s.time < shot.at - STEP) stepOnce(s);
      assert.equal(pad(s, shot.side, cast).lateShot, false);
      while (s.time < shot.at + delay) stepOnce(s);
      assert.equal(pad(s, shot.side, cast).lateShot, true);
      assert.equal(pad(s, shot.side === 1 ? -1 : 1, cast).lateShot, false);
      const hp = host.hp;
      const events = playButtons(s, shot.side === 1 ? 'R' : 'L');
      const returned = events.some(
        (e) => e.type === 'hit' && e.returned === shot.uid,
      );
      assert.equal(returned, delay === 0.18);
      assert.equal(host.hp, hp - (returned ? 1 : 0));
      assert.equal(s.enemies.includes(shot), false);
      assert.equal(pad(s, shot.side, cast).lateShot, false);
    }
  }
});

void test('the first of two staged toasts keeps its warning on the small key while the next toast owns the timing ring', (t) => {
  const { s, host } = armedLead(17, 820);
  const first = bossLaunch(s, host);
  while (s.time < first.at + 0.18) stepOnce(s);
  const { cast, draw, pads } = offstage(t, s);
  const next = s.enemies.find((e) => e !== first && e.owner === host.uid);
  if (!next) throw new Error('Missing second toast');
  assert.equal(first.side, -1);
  assert.equal(next.side, first.side);
  const cue = pad(s, first.side, cast);
  assert.equal(cue.lateShot, true);
  assert.equal(cue.times[0], next.at - s.time);
  for (const [width, height, inset, bottom] of [
    [320, 480],
    [320, 568],
    [568, 320, 44, 21],
  ] as const) {
    const { layout } = draw(width, height, inset, bottom);
    const alarm = pads.view.children[0]?.getChildByLabel('late shot', true);
    if (!alarm) throw new Error('Missing shot warning');
    assert.equal(alarm.visible, true);
    const { minX, maxX, minY, maxY } = alarm.getBounds();
    const { x, y, w, h } = layout.pads.L;
    assert.ok(minX > x && maxX < x + w * 0.26);
    assert.ok(minY > y && maxY < y + h);
  }
  playButtons(s, 'L');
  draw(320, 568);
  assert.equal(
    pads.view.children[0]?.getChildByLabel('late shot', true)?.visible,
    false,
  );
});

void test('a missed cake drops the warning on contact even as its thrower closes in', (t) => {
  const { s, host } = bossBout(1);
  const cast = stage(t);
  const shot = bossLaunch(s, host);
  while (s.time < shot.at + 0.35) stepOnce(s);
  assert.equal(pad(s, shot.side, cast).lateShot, true);
  while (s.time < shot.at + 0.4) stepOnce(s);
  assert.equal(s.tally.hurts, 1);
  const cue = pad(s, shot.side, cast);
  assert.equal(cue.live, true);
  assert.equal(cue.lateShot, false);
});
