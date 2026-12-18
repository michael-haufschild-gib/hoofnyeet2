import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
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
import { Incoming } from '../../src/view/pads';
import { fitLayout } from '../../src/view/stage';
import { marchingSheep } from '../combat/entrants';

function stage(t: TestContext) {
  const layer = new Litter().view;
  const floor = new Litter().view;
  const art = new FuryArt();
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

void test('the urgent offscreen arrow retires as the combine enters the screen and still warns of a trailing runner', (t) => {
  const cast = stage(t);
  const s = lastWave(0);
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
  runner.kind = 'grunt';
  assert.equal(seek(0.32, 290), 'ordinary');
  runner.kind = 'vip';
  assert.equal(seek(0.32, 290), 'clear');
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
