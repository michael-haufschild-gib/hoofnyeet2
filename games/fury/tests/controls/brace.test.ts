import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { createFury } from '../../src/sim/sim';
import { REACH, STEP, STRIKE, SWEET } from '../../src/sim/tuning';
import { placeEnemy } from '../../src/sim/combat/paths';
import { SPECIAL_TICKS } from '../../src/sim/combat/special';
import { kickable } from '../../src/sim/combat/kick';
import { deflects } from '../../src/sim/combat/blast';
import { fitLayout } from '../../src/view/stage';
import { posterLines } from '../support/lettering';
import { kickFloor, pairedStacks } from './stand-fixture';
import { Incoming } from '../../src/view/pads';
import { chargedWave, marchingSheep, playButtons } from '../combat/entrants';
import { bossBout } from '../combat/late-cast';
import { weaponStage } from '../support/weapon-stage';

async function lane(t: TestContext, s = createFury({ seed: 11 })) {
  const { cast, layout } = await weaponStage(t);
  const cue = new Incoming();
  if (s.phase === 'intro') s.phase = 'wave';
  function read(side: -1 | 1) {
    cast.update(s, s.time, 0, layout.span);
    cue.read(s, side, layout.span, cast);
    return [cue.live, cue.wait];
  }
  function clangTarget() {
    assert.deepEqual(read(1), [true, false]);
    assert.equal(cue.tin, '');
    playButtons(s);
    assert.deepEqual(read(1), [true, false]);
    assert.equal(cue.tin, '×2');
    const out = playButtons(s, 'R');
    return out.find((e) => e.type === 'clang')?.uid;
  }
  function checkHit(uid: number) {
    assert.deepEqual(read(-1), [true, false]);
    const out = playButtons(s, 'L');
    assert.equal(out.find((e) => e.type === 'hit')?.uid, uid);
  }
  return { s, read, cue, clangTarget, checkHit };
}

void test('an unwitnessed miss needs two taps until the first clean press on the recovering hoof', async (t) => {
  const { s, read, cue, checkHit } = await lane(t);
  s.stop = 28;
  marchingSheep(s, 1, 1);
  playButtons(s, 'L');
  playButtons(s);
  const tin = marchingSheep(s, 0.32, -1);
  tin.hard = true;
  while (s.step < 53) playButtons(s);
  assert.deepEqual(read(-1), [true, false]);
  assert.equal(cue.tin, '×2');
  playButtons(s);
  checkHit(tin.uid);
  assert.equal(cue.tin, '');
});

void test('the last tick of mercy calls for two taps before a nearer helmet reclaims the hoof from its escort', async (t) => {
  const { s, clangTarget } = await lane(t);
  s.stop = 32;
  const tin = marchingSheep(s, 0.32, 1);
  tin.hard = true;
  playButtons(s, 'R');
  while (s.step < 39) playButtons(s);
  marchingSheep(s, s.time + 0.13, 1);
  s.pony.invuln = (s.step + 2) * STEP;
  assert.equal(clangTarget(), tin.uid);
});

void test('a tin egg shows two taps then gives the late arrow to the returning hoof beside the charging boss', async (t) => {
  const { s, host } = bossBout(27);
  const { read, cue } = await lane(t, s);
  while (s.step < 255) playButtons(s);
  playButtons(s, 'L');
  while (s.step < 305) playButtons(s);
  const egg = s.enemies.find((e) => e.owner === host.uid);
  if (!egg) assert.fail('Missing opening egg');
  assert.deepEqual(read(-1), [true, false]);
  assert.equal(cue.tin, '×2');
  assert.equal(cue.lateShot, false);
  assert.equal(
    playButtons(s, 'L').find((e) => e.type === 'clang')?.uid,
    egg.uid,
  );
  while (s.step < 348) playButtons(s);
  playButtons(s, 'R');
  while (s.step < 355) playButtons(s);
  assert.equal(kickable(s, egg, -1), true);
  assert.equal(kickable(s, host, -1), true);
  assert.deepEqual(read(-1), [true, false]);
  assert.equal(cue.tin, '');
  assert.equal(cue.lateShot, true);
  const out = playButtons(s, 'L');
  assert.equal(out.find((e) => e.type === 'hit')?.uid, egg.uid);
});

void test('WAIT clears for a fresh helmet on the first press that will reach its wearer', async (t) => {
  const { s, read, checkHit } = await lane(t);
  s.stop = 29;
  const tin = marchingSheep(s, 0.5, -1);
  tin.hard = true;
  tin.at = (REACH - STRIKE) / tin.v + 1.5 * STEP;
  placeEnemy(tin, s.time);
  assert.deepEqual(read(-1), [false, true]);
  playButtons(s);
  assert.ok(tin.d > REACH);
  checkHit(tin.uid);
});

void test('the two-tap cue returns before a tap loses Dung Fu coverage against a helmet', async (t) => {
  const { s, clangTarget } = await lane(t, chargedWave(1));
  s.stop = 29;
  s.tally.hits = 25;
  const tin = marchingSheep(s, 1.04, 1);
  tin.hard = true;
  tin.hp = tin.maxHp = 3;
  playButtons(s, 'S');
  assert.equal(s.meter.special?.id, 'dung');
  while (s.step < 78) playButtons(s);
  playButtons(s, 'R');
  while (s.step < SPECIAL_TICKS.dung - 1) playButtons(s);
  assert.equal(clangTarget(), tin.uid);
});

void test('an expiring Rampage clears the light for a helmet beyond ordinary reach', async (t) => {
  const { s, read } = await lane(t);
  s.stop = 29;
  const tin = marchingSheep(s, 0.34, -1);
  tin.hard = true;
  s.meter.until = 2 * STEP;
  assert.deepEqual(read(-1), [true, false]);
  playButtons(s);
  assert.deepEqual(read(-1), [false, true]);
  const out = playButtons(s, 'L');
  assert.equal(out.find((e) => e.type === 'kick')?.grade, 'whiff');
});

void test('a long Rampage hoof lights on the landing lane as a dodger touches down', async (t) => {
  const { s, read } = await lane(t);
  s.stop = 29;
  s.mods.reach = 1.25;
  s.meter.until = 2;
  const runner = marchingSheep(s, 0, -1);
  runner.kind = 'dodger';
  runner.flips = 1;
  playButtons(s, 'L');
  assert.equal(runner.path.type, 'arc');
  assert.equal(s.grid.beat / STEP, 50);
  while (s.step < 49) playButtons(s);
  assert.deepEqual(read(1), [false, false]);
  playButtons(s);
  assert.deepEqual(read(1), [true, false]);
  const out = playButtons(s, 'R');
  assert.equal(s.step, 51);
  assert.equal(out.find((e) => e.type === 'hit')?.uid, runner.uid);
});

void test('gold appears for the first perfect drive and clears when the next press would miss the sweet spot', async (t) => {
  const { s, read, cue } = await lane(t);
  s.stop = 29;
  const right = marchingSheep(s, 0.2, 1);
  right.at = (SWEET - STRIKE) / right.v + 1.5 * STEP;
  placeEnemy(right, s.time);
  marchingSheep(s, 0, -1);
  assert.deepEqual(read(1), [true, false]);
  assert.equal(cue.loaded, false);
  playButtons(s);
  assert.deepEqual(read(1), [true, false]);
  assert.equal(cue.loaded, true);
  assert.equal(
    playButtons(s, 'R').find((e) => e.type === 'kick')?.grade,
    'perfect',
  );
  while (s.step < 21) playButtons(s);
  assert.deepEqual(read(-1), [true, false]);
  assert.equal(cue.loaded, true);
  playButtons(s);
  assert.deepEqual(read(-1), [true, false]);
  assert.equal(cue.loaded, false);
  assert.equal(
    playButtons(s, 'L').find((e) => e.type === 'kick')?.grade,
    'good',
  );
});

void test('a miss forecasts both stacked helmets then each pad counts down only its own real clangs through a phone turn', async (t) => {
  const { s, draw, to, a, b } = await pairedStacks(t);
  playButtons(s, 'L', 'R');
  assert.deepEqual(draw(), [
    ['WAIT', 'HOOF'],
    ['WAIT', 'YEET'],
  ]);
  to(36);
  for (const [w, h] of [
    [320, 568],
    [568, 320],
    [1280, 720],
  ] as const) {
    assert.deepEqual(draw(w, h), [
      ['×3', 'HOOF'],
      ['×3', 'YEET'],
    ]);
  }
  assert.equal(playButtons(s, 'R').find((e) => e.type === 'clang')?.uid, b.uid);
  assert.deepEqual(draw(568, 320), [
    ['×3', 'HOOF'],
    ['×2', 'YEET'],
  ]);
  to(46);
  const next = playButtons(s, 'L', 'R');
  assert.deepEqual(
    next.filter((e) => e.type === 'clang').map((e) => e.uid),
    [a.uid, b.uid],
  );
  assert.deepEqual(draw(), [['×2', 'HOOF'], ['YEET']]);
  assert.equal(s.tally.hits, 0);
  to(56);
  assert.equal(
    playButtons(s, 'L', 'R').find((e) => e.type === 'hit')?.uid,
    b.uid,
  );
  assert.deepEqual(draw(), [['HOOF'], ['YEET']]);
});

void test('only the braced rider takes a split through two hoof contacts and releases the mark when the tin tumbles', async (t) => {
  const { a, b, cast, s, draw, stamps, to } = await pairedStacks(t);
  playButtons(s, 'L');
  to(35);
  assert.equal(deflects(s, b, 'blast'), true);
  draw();
  const [plate] = stamps('tin rivets');
  if (!plate) assert.fail('Missing braced strap');
  assert.equal(plate.x < 0, true);
  assert.equal(stamps('tin split').length, 0);
  playButtons(s, 'L');
  draw();
  assert.equal(stamps('tin rivets').length, 0);
  const [split] = stamps('tin split');
  if (!split) assert.fail('Missing split');
  const hat = stamps('tin helmet').find((h) => h.x < 0);
  if (!hat) assert.fail('Missing left hat');
  assert.deepEqual(
    [split.x, split.y, split.rotation],
    [hat.x, hat.y, hat.rotation],
  );
  assert.ok(split.zIndex > hat.zIndex);
  const width = Math.abs(split.scale.x);
  to(45);
  assert.equal(playButtons(s, 'L').find((e) => e.type === 'clang')?.uid, a.uid);
  draw(568, 320);
  assert.equal(stamps('tin split')[0], split);
  assert.ok(Math.abs(split.scale.x) > 1.25 * width);
  assert.deepEqual(
    [split.x, split.y, split.rotation],
    [hat.x, hat.y, hat.rotation],
  );
  assert.equal(stamps('tin split').length, 1);
  a.hard = false;
  draw();
  assert.equal(stamps('tin split').length, 0);
  assert.equal(cast.tins.falling()[0], hat);
  hat.destroy();
  cast.clear();
  assert.equal(split.destroyed, true);
  assert.equal(plate.destroyed, true);
});

void test('an early stack or a clean hoof keeps the old one and two kick cues without advertising a third press', async (t) => {
  const { s, draw, to, stamps } = await pairedStacks(t, 30);
  playButtons(s, 'R');
  to(36);
  assert.deepEqual(draw(), [['HOOF'], ['×2', 'YEET']]);
  assert.equal(stamps('tin rivets').length, 0);
  assert.equal(stamps('tin split').length, 0);
});

void test('Again lets the same pair of four-deep riders call for two taps without the brass brace', async (t) => {
  const { s, draw, to, stamps } = await pairedStacks(t);
  s.checkpoint.tries = 1;
  playButtons(s, 'L', 'R');
  to(36);
  assert.deepEqual(draw(), [
    ['×2', 'HOOF'],
    ['×2', 'YEET'],
  ]);
  assert.equal(stamps('tin rivets').length, 0);
  assert.equal(stamps('tin split').length, 0);
});

void test('two and three kick calls fill the helmet slot and ride each spring clear of both verbs through a turn', async (t) => {
  const { s, pads, cast, draw } = await kickFloor(t);
  s.stop = 36;
  const left = marchingSheep(s, 0.42, -1);
  left.hard = true;
  left.riders = 4;
  marchingSheep(s, 0.42, 1).hard = true;
  playButtons(s, 'L', 'R');
  draw();
  const keys = pads.view.children.slice(0, 2).map(({ children }) => {
    const face = children.at(-1);
    if (!face) throw new Error('Missing moving face');
    const hat = face.getChildByLabel('tin warning');
    if (!hat) throw new Error('Missing helmet slot');
    assert.equal(posterLines(face.children)[0]?.text, 'WAIT');
    return { face, hat };
  });
  while (s.step < 36) playButtons(s);
  for (const [width, height, side, bottom, dpr, device, minimum] of [
    [320, 568, 0, 0, 2, 'mobile', 25],
    [480, 270, 44, 21, 2, 'mobile', 15],
    [568, 320, 0, 0, 1, 'mobile', 18],
    [568, 320, 44, 21, 2, 'mobile', 15],
    [390, 844, 0, 0, 3, 'mobile', 33],
    [1280, 720, 0, 0, 1, 'desktop', 37],
    [320, 480, 0, 34, 2, 'mobile', 16],
    [320, 568, 0, 0, 2, 'mobile', 25],
  ] as const) {
    const safe = { top: 0, left: side, right: side, bottom };
    const fit = fitLayout({ width, height, dpr, safe }, device);
    for (const pressed of [false, true, false]) {
      if (pressed) {
        pads.press(-1);
        pads.press(1);
      }
      pads.update(s, fit, cast, 0.12);
      for (const [i, { face, hat }] of keys.entries()) {
        const [n, verb] = posterLines(face.children);
        if (!n || !verb) throw new Error('Missing tin count');
        assert.equal(face.y > 0, pressed);
        assert.equal(hat.visible, true);
        assert.equal(n.text, i ? '×2' : '×3');
        assert.equal(verb.text, i ? 'YEET' : 'HOOF');
        const box = i ? fit.pads.R : fit.pads.L;
        const b = n.getBounds();
        const v = verb.getBounds();
        const brim = hat.getBounds();
        assert.ok(b.height >= minimum && b.width >= minimum);
        assert.ok(b.width <= box.w * 0.2);
        assert.ok(brim.minY >= box.y && brim.maxY < b.minY);
        assert.ok(b.minX >= box.x && b.maxX <= box.x + box.w);
        assert.ok(b.maxY <= box.y + box.h);
        const gap = i
          ? Math.min(b.minX, brim.minX) - v.maxX
          : v.minX - Math.max(b.maxX, brim.maxX);
        assert.ok(gap >= 1);
        assert.equal(n.scale.x, n.scale.y);
        assert.equal(n.tint, 0xfff3a0);
      }
    }
  }
});
