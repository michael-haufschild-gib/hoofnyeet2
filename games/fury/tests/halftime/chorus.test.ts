import assert from 'node:assert/strict';
import test from 'node:test';
import type { PonyView } from '../../src/view/pony-view';
import { marchingSheep } from '../combat/entrants';
import { halftimeRail } from './rail';

type Rail = Awaited<ReturnType<typeof halftimeRail>>;

function strike({ s, play }: Rail, ...actions: ('L' | 'R')[]) {
  for (const action of actions)
    marchingSheep(s, s.time, action === 'L' ? -1 : 1);
  return play(...actions);
}

function open(test: Rail) {
  test.s.tape = [-1, 1, -1];
  const calls = strike(test, 'R');
  assert.deepEqual(
    calls.find((e) => e.type === 'trick'),
    {
      type: 'trick',
      id: 'scissor',
      side: 1,
    },
  );
  return test.stage.decor.getChildByLabel('three kittens');
}

function boards(row: NonNullable<ReturnType<typeof open>>) {
  return row.children.map((cat) => {
    const board = cat.getChildAt<PonyView['shadow']>(0);
    assert.equal(board.label, 'kick line');
    assert.equal(board.context.destroyed, false);
    return board.context;
  });
}

void test('a Farm Scissor awards its normal trick with no extra kittens over the opening wave', async (t) => {
  const test = await halftimeRail(t, 0);
  assert.equal(open(test), null);
  assert.equal(test.s.tally.tricks, 1);
});

void test('two perfect feet on one tick raise all six paws and the eighth alternating hit punts the spectators', async (t) => {
  const rail = await halftimeRail(t, 3);
  const row = open(rail);
  assert.deepEqual(rail.sounds, ['kittens']);
  if (!row) throw new Error('Missing chorus');
  const geometry = boards(row);
  assert.deepEqual(
    row.children.map((cat) => cat.label),
    ['deadpan', 'deadpan', 'deadpan'],
  );
  rail.advance(35);
  strike(rail, 'L', 'R');
  rail.advance(8);
  for (const cat of row.children) {
    const left = cat.getChildByLabel('left paw', true);
    const right = cat.getChildByLabel('right paw', true);
    if (!left || !right) throw new Error('Missing feet');
    assert.ok(left.rotation > 2.2);
    assert.ok(right.rotation < -2.2);
    assert.equal(cat.getChildByLabel('crowd surfer')?.visible, false);
  }
  rail.advance(28);
  strike(rail, 'L');
  rail.advance(35);
  const last = strike(rail, 'R');
  assert.deepEqual(
    last.find((e) => e.type === 'trick'),
    {
      type: 'trick',
      id: 'riverdance',
      side: 1,
    },
  );
  rail.advance(14);
  for (const cat of row.children)
    assert.equal(cat.getChildByLabel('crowd surfer')?.visible, true);
  rail.advance(17);
  for (const cat of row.children) {
    const fan = cat.getChildByLabel('crowd surfer');
    if (!fan) throw new Error('Missing spectator');
    assert.ok(fan.y < -260);
  }
  rail.advance(64);
  assert.equal(row.destroyed, true);
  assert.deepEqual(
    geometry.map((g) => g.destroyed),
    [true, true, true],
  );
  assert.equal(open(rail), null);
});

void test('a repeated PERFECT after the Scissor tips every kitten face first and Again resets admission', async (t) => {
  const rail = await halftimeRail(t, 5);
  const row = open(rail);
  if (!row) throw new Error('Missing chorus');
  const geometry = boards(row);
  const fan = rail.art.fan('guardFan');
  rail.advance(35);
  strike(rail, 'R');
  rail.advance(27);
  for (const cat of row.children) {
    assert.ok(Math.abs(cat.rotation) > 1.4);
    assert.equal(cat.getChildByLabel('crowd surfer')?.visible, false);
  }
  rail.show.clear();
  assert.equal(row.destroyed, true);
  assert.deepEqual(
    geometry.map((g) => g.destroyed),
    [true, true, true],
  );
  assert.equal(fan.destroyed, false);
  assert.equal(open(rail)?.children.length, 3);
});

void test('a carried Riverdance raises three kittens before they punt the fans and spends one booking', async (t) => {
  const rail = await halftimeRail(t, 4);
  rail.s.tape = [1, 1, -1, 1, -1, 1, -1, 1];
  const trick = strike(rail, 'L').find((ev) => ev.type === 'trick');
  assert.deepEqual(trick, { type: 'trick', id: 'riverdance', side: -1 });
  assert.equal(rail.s.tally.tricks, 1);
  const line = rail.stage.decor.getChildByLabel('three kittens');
  if (!line) assert.fail('Missing Riverdance');
  const fans = line.children.map((cat) => {
    const fan = cat.getChildByLabel('crowd surfer');
    if (!fan) assert.fail('Missing volunteer');
    return fan;
  });
  assert.deepEqual(
    line.children.map((cat) => cat.alpha),
    [0, 0, 0],
  );
  const entry = line.children.map((cat) => cat.y);
  rail.advance(22);
  assert.deepEqual(
    line.children.map((cat) => cat.alpha),
    [1, 1, 1],
  );
  for (const [i, cat] of line.children.entries())
    assert.ok((entry[i] ?? cat.y) - cat.y > 120);
  assert.deepEqual(
    fans.map((fan) => fan.visible),
    [false, false, false],
  );
  rail.advance(22);
  assert.deepEqual(
    fans.map((fan) => fan.visible),
    [true, true, true],
  );
  for (const fan of fans) assert.ok(fan.y < -90 && fan.y > -110);
  rail.advance(16);
  for (const fan of fans) assert.ok(fan.y < -260);
  rail.advance(64);
  assert.equal(line.destroyed, true);
  assert.equal(open(rail), null);
  assert.deepEqual(rail.sounds, ['kittens']);
});

void test('a carried eighth stamp before the fourth fight keeps the normal trick without booking the kittens', async (t) => {
  const rail = await halftimeRail(t, 2);
  rail.s.tape = [-1, 1, -1, 1, -1, 1, -1];
  const trick = strike(rail, 'R').find((ev) => ev.type === 'trick');
  assert.equal(trick?.id, 'riverdance');
  assert.equal(rail.stage.decor.getChildByLabel('three kittens'), null);
  assert.deepEqual(rail.sounds, []);
});
