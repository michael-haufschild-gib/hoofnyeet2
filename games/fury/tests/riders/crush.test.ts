import assert from 'node:assert/strict';
import test from 'node:test';
import { redeemSpecial } from '../../src/sim/combat/charge';
import { marchingSheep, playButtons } from '../combat/entrants';
import { armedLead, bossLaunch } from '../combat/late-cast';
import { pairedStacks } from '../controls/stand-fixture';
import { contactStage } from '../support/contacts';

void test('only a load that can cost two hearts in overtime brings its iron teeth on both lanes', (t) => {
  const { s, actors, draw } = contactStage(t);
  const a = marchingSheep(s, 0.72, -1);
  const b = marchingSheep(s, 0.72, 1);
  a.hard = b.hard = true;
  a.riders = 6;
  b.riders = 5;
  function marked(level: number, hearts = 3, max = 3) {
    s.stop = level - 1;
    s.pony.hearts = hearts;
    s.pony.maxHearts = max;
    draw();
    const lanes = (label: string) =>
      actors
        .getChildrenByLabel(label)
        .filter((g) => g.visible)
        .map((g) => Math.sign(g.x));
    const teeth = lanes('crush tread');
    assert.deepEqual(lanes('tin horns'), teeth);
    return teeth;
  }
  assert.deepEqual(marked(45), []);
  assert.deepEqual(marked(84), []);
  assert.deepEqual(marked(85), [-1]);
  assert.deepEqual(marked(96), [-1]);
  assert.deepEqual(marked(97), [-1, 1]);
  assert.deepEqual(marked(97, 2), []);
  assert.deepEqual(marked(97, 2, 2), []);
  a.hard = false;
  assert.deepEqual(marked(97), [1]);
  s.tally.recent = ['LRXLL.RX'];
  assert.deepEqual(marked(97), [1]);
  assert.deepEqual(marked(101), []);
  b.riders = 4;
  assert.deepEqual(marked(97), []);
  delete s.tally.recent;
  assert.deepEqual(marked(101), [1]);
});

void test('a six-rider tread follows the bend through a phone turn then leaves with the real two-heart hit', (t) => {
  const { s, actors, cast, draw, advance } = contactStage(t);
  s.stop = 84;
  s.pony.hearts = s.pony.maxHearts = 3;
  const e = marchingSheep(s, 1.7, 1);
  e.hard = true;
  e.riders = 6;
  draw(290);
  const tread = actors.getChildByLabel('crush tread');
  if (!tread) assert.fail('Missing loaded approach');
  const horns = actors.getChildByLabel('tin horns');
  if (!horns) assert.fail('Missing helmet warning');
  const start = tread.x;
  for (const width of [290, 417, 290]) {
    draw(width);
    const actor = cast.where(e.uid);
    if (!actor) assert.fail('Missing actor');
    assert.equal(tread.x, actor.x);
    assert.equal(actors.getChildByLabel('tin horns'), horns);
    assert.equal(horns.visible, true);
    assert.ok(horns.getBounds().bottom < actor.y);
    assert.ok(tread.y > actor.y);
    assert.ok(tread.getBounds().bottom <= 0);
    assert.equal(actors.getChildByLabel('crush tread'), tread);
  }
  let hurt;
  for (let i = 0; i < 240 && !hurt; i++) {
    hurt = advance().find((ev) => ev.type === 'hurt');
    if (i % 10 === 0 || hurt) draw(290);
  }
  assert.equal(hurt?.hearts, 1);
  assert.equal(tread.visible, false);
  assert.equal(horns.visible, false);
  assert.ok(start - tread.x > 90);
  cast.clear();
  assert.equal(tread.destroyed, true);
  assert.equal(horns.destroyed, true);
});

void test('two crushing stacks keep their shoes beneath the tin through a real clang and a three-tap cue', async (t) => {
  const { s, draw, to, stamps: visible } = await pairedStacks(t, 85, 6);
  playButtons(s, 'L', 'R');
  to(36);
  assert.deepEqual(draw(320, 568), [
    ['×3', 'HOOF'],
    ['×3', 'YEET'],
  ]);
  const pair = visible('crush tread');
  assert.equal(pair.length, 2);
  assert.equal(visible('tin rivets').length, 2);
  const clang = playButtons(s, 'L').find((e) => e.type === 'clang');
  assert.equal(clang?.side, -1);
  assert.deepEqual(draw(568, 320), [
    ['×2', 'HOOF'],
    ['×3', 'YEET'],
  ]);
  assert.equal(visible('tin split').length, 1);
  assert.equal(visible('crush tread').length, 2);
  assert.equal(visible('tin rivets').length, 1);
  for (const [i, mark] of visible('crush tread').entries()) {
    assert.equal(pair[i], mark);
    const body = visible('sheep').find((a) => a.x * mark.x > 0);
    if (!body) assert.fail('Missing porter');
    assert.ok(mark.zIndex < body.zIndex);
    assert.ok(mark.getBounds().top > body.y);
  }
});

void test('a staged post-century shot and its charging boss gain teeth together and a fresh paid POWER clears both', (t) => {
  const { cast, actors } = contactStage(t);
  const { s, host } = armedLead(109);
  const shot = bossLaunch(s, host);
  shot.hard = false;
  s.pony.hearts = s.pony.maxHearts = 3;
  const marks = () => {
    cast.update(s, s.time, 0, 290);
    return actors.getChildrenByLabel('crush tread').filter((v) => v.visible);
  };
  for (let i = 0; i < 20; i++) playButtons(s);
  assert.equal(host.path.type, 'hold');
  const [round] = marks();
  if (!round) assert.fail('Missing airborne iron');
  assert.equal(round.x, cast.where(shot.uid)?.x);
  const low = round.y;
  for (let i = 0; i < 30; i++) playButtons(s);
  assert.equal(host.path.type, 'lunge');
  const wave = marks();
  assert.equal(wave.length, 3);
  const up = wave.find((g) => g.x === cast.where(shot.uid)?.x);
  if (!up) assert.fail('Missing rising round');
  assert.ok(up.y < low - 45);
  assert.equal(
    wave.find((g) => g.x === cast.where(host.uid)?.x)?.visible,
    true,
  );
  s.meter.special = {
    id: 'copter',
    atHit: 20,
    startTick: s.step,
    caught: [],
    footwork: { code: 'LLRR.LL', side: 1 },
  };
  assert.equal(redeemSpecial(s, s.meter.special), true);
  assert.equal(s.tally.lastSpecial, undefined);
  delete s.meter.special;
  assert.deepEqual(s.tally.recent, ['LLRR.LL']);
  assert.equal(marks().length, 0);
  assert.equal(s.pony.hearts, 3);
  s.tally.recent = ['LLRR.LL', 'LLRR.LL', 'LLRR.LL', 'LLRR.LL'];
  assert.equal(marks().length, 3);
});

void test('a six-rider helmet carries two hot horns through the clang while its five-rider twin shows the same tap count', async (t) => {
  const { s, draw, to, b, stamps } = await pairedStacks(t, 96, 6);
  b.riders = 5;
  playButtons(s, 'L', 'R');
  to(36);
  assert.deepEqual(draw(), [
    ['×3', 'HOOF'],
    ['×3', 'YEET'],
  ]);
  const [pair] = stamps('tin horns');
  const hat = stamps('tin helmet').find((h) => h.x < 0);
  if (!hat || !pair) assert.fail('Missing loaded left helmet');
  const pinned = () => {
    assert.equal(stamps('tin horns').length, 1);
    assert.equal(stamps('tin horns')[0], pair);
    assert.deepEqual(
      [pair.x, pair.y, pair.rotation],
      [hat.x, hat.y, hat.rotation],
    );
    assert.ok(pair.zIndex > hat.zIndex);
    assert.ok(pair.scale.x < 0);
  };
  pinned();
  if (!('containsPoint' in pair) || typeof pair.containsPoint !== 'function')
    assert.fail('Missing helmet ink');
  for (const side of [-1, 1]) {
    assert.equal(pair.containsPoint({ x: 88 * side, y: -77 }), true);
    assert.equal(pair.containsPoint({ x: 47 * side, y: -77 }), false);
  }
  assert.equal(pair.containsPoint({ x: 0, y: -66 }), false);
  assert.equal(stamps('tin rivets').length, 2);
  assert.equal(playButtons(s, 'L').find((e) => e.type === 'clang')?.side, -1);
  assert.deepEqual(draw(568, 320), [
    ['×2', 'HOOF'],
    ['×3', 'YEET'],
  ]);
  pinned();
  assert.equal(stamps('tin split').length, 1);
  s.stop = 96;
  draw();
  assert.deepEqual(
    stamps('tin horns').map((g) => Math.sign(g.scale.x)),
    [-1, 1],
  );
  b.riders = 4;
  draw();
  pinned();
});
