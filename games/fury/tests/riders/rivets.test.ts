import assert from 'node:assert/strict';
import test from 'node:test';
import { deflects } from '../../src/sim/combat/blast';
import { playButtons } from '../combat/entrants';
import { pairedStacks, standsLayout } from '../controls/stand-fixture';

void test('a toothy stack sheds one stud per hoof clang then exposes the break while the other cap still holds', async (t) => {
  const { a, b, draw, s, stamps, to } = await pairedStacks(t, 96, 6);
  playButtons(s, 'L', 'R');
  to(36);
  draw();
  assert.equal(stamps('tin rivets').length, 2);
  const right = playButtons(s, 'R').find((e) => e.type === 'clang');
  assert.equal(right?.uid, b.uid);
  to(40);
  assert.deepEqual(draw(), [
    ['×3', 'HOOF'],
    ['×2', 'YEET'],
  ]);
  const [stud] = stamps('tin stud');
  const [chip] = stamps('tin split');
  if (!stud || !chip) assert.fail('The cracked strap needs its last bolt');
  assert.ok(stud.x > 0 && stud.zIndex > chip.zIndex);
  assert.deepEqual(
    [stud.x, stud.y, stud.rotation],
    [chip.x, chip.y, chip.rotation],
  );
  const width = stud.getLocalBounds().width * Math.abs(stud.scale.x);
  assert.ok(width * standsLayout(320, 568).zoom >= 10);

  to(46);
  const both = playButtons(s, 'L', 'R').filter((e) => e.type === 'clang');
  assert.deepEqual(
    both.map((e) => e.uid),
    [a.uid, b.uid],
  );
  to(48);
  assert.deepEqual(draw(568, 320), [['×2', 'HOOF'], ['YEET']]);
  assert.equal(stamps('tin rivets').length, 0);
  assert.equal(stamps('tin stud').length, 1);
  assert.equal(stamps('tin stud')[0], stud);
  assert.ok(stud.x < 0 && stud.scale.x < 0);
  const crack = stamps('tin split').find((item) => item.x > 0);
  if (!crack) assert.fail('The last clang must open the right visor');
  const span = crack.getLocalBounds().width * Math.abs(crack.scale.x);
  assert.ok(span * standsLayout(568, 320).zoom >= 12);
  assert.equal(stamps('tin horns').length, 2);
});

void test('a light brace opens only on a hoof receipt and the pool clears when its wearer departs', async (t) => {
  const { b, cast, draw, s, stamps, to } = await pairedStacks(t, 30);
  playButtons(s, 'R');
  to(36);
  assert.equal(deflects(s, b, 'blast'), true);
  assert.deepEqual(draw(), [['HOOF'], ['×2', 'YEET']]);
  assert.equal(stamps('tin split').length, 0);
  const [bolt] = stamps('tin stud');
  if (!bolt) assert.fail('Missing single bolt');
  assert.ok(bolt.x > 0);
  const clangs = playButtons(s, 'R').filter((e) => e.type === 'clang');
  assert.equal(clangs.find((e) => e.side === 1)?.uid, b.uid);
  to(44);
  assert.deepEqual(draw(), [['HOOF'], ['YEET']]);
  assert.equal(stamps('tin stud').length, 0);
  assert.equal(stamps('tin split').length, 1);
  to(46);
  assert.equal(playButtons(s, 'R').find((e) => e.type === 'hit')?.uid, b.uid);
  draw();
  assert.equal(stamps('tin split').length, 0);
  cast.clear();
  assert.equal(bolt.destroyed, true);
});

void test('a recovered hoof on Again clears its stud with the pad arrow without inventing a crack', async (t) => {
  const { s, draw, to, stamps } = await pairedStacks(t);
  s.checkpoint.tries = 1;
  playButtons(s, 'L');
  to(47);
  assert.deepEqual(draw()[0], ['×2', 'HOOF']);
  assert.equal(stamps('tin stud').length, 1);
  to(48);
  assert.deepEqual(draw()[0], ['HOOF']);
  assert.equal(stamps('tin stud').length, 0);
  assert.equal(stamps('tin split').length, 0);
});

void test('mixed ordinary braces keep a legible pair and a lone bolt until AUTO takes the kick', async (t) => {
  const { b, draw, s, stamps, to } = await pairedStacks(t);
  delete b.riders;
  playButtons(s, 'L', 'R');
  to(36);
  assert.deepEqual(draw(), [
    ['×3', 'HOOF'],
    ['×2', 'YEET'],
  ]);
  const [plate] = stamps('tin rivets');
  if (!plate) assert.fail('Missing twin studs');
  const { zoom } = standsLayout(320, 568);
  const width = plate.getLocalBounds().width * Math.abs(plate.scale.x);
  assert.ok(plate.x < 0 && width * zoom >= 13);
  assert.equal(stamps('tin stud').length, 1);
  s.meter.armed = true;
  assert.deepEqual(draw(), [['HOOF'], ['YEET']]);
  assert.equal(stamps('tin rivets').length, 0);
  assert.equal(stamps('tin stud').length, 0);
  assert.equal(stamps('tin split').length, 0);
});
