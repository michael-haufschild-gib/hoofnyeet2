import assert from 'node:assert/strict';
import test from 'node:test';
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
  assert.equal(open(rail), null);
});

void test('a repeated PERFECT after the Scissor tips every kitten face first and Again resets admission', async (t) => {
  const rail = await halftimeRail(t, 5);
  const row = open(rail);
  if (!row) throw new Error('Missing chorus');
  rail.advance(35);
  strike(rail, 'R');
  rail.advance(27);
  for (const cat of row.children) {
    assert.ok(Math.abs(cat.rotation) > 1.4);
    assert.equal(cat.getChildByLabel('crowd surfer')?.visible, false);
  }
  rail.show.clear();
  assert.equal(row.destroyed, true);
  assert.equal(open(rail)?.children.length, 3);
});
