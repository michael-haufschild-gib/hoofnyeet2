import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { marchingSheep } from '../combat/entrants';
import { halftimeRail } from './rail';

async function date(t: TestContext) {
  const rail = await halftimeRail(t, 2);
  const { s, stage, advance } = rail;
  const first = marchingSheep(s, 0.55, 1);
  const second = marchingSheep(s, 0.55, -1);
  first.kind = second.kind = 'pinata';
  first.actor = 'braces';
  second.actor = 'frenchie';
  advance(48);
  const pair = stage.decor.getChildByLabel('birds for some reason');
  if (!pair) throw new Error('Missing roosters');
  const left = pair.getChildByLabel('left cock');
  const right = pair.getChildByLabel('right cock');
  if (!left || !right) throw new Error('Missing birds');
  return { ...rail, pair, left, right };
}

void test('a simultaneous kiss joins the actual beak pivots and flips the pair into one heart', async (t) => {
  const { pair, play, advance, left, right, sounds } = await date(t);
  const hit = play('R', 'L');
  assert.equal(hit.find((e) => e.type === 'jackpot')?.prize, 'kiss');
  advance(24);
  assert.ok(Math.abs(left.x - right.x) < 0.01);
  assert.equal(left.y, right.y);
  assert.equal(pair.getChildByLabel('rebound date')?.visible, false);
  advance(31);
  const heart = pair.getChildByLabel('lovebirds');
  if (!heart) throw new Error('Missing heart');
  assert.equal(heart.visible, true);
  assert.ok(heart.scale.x > 1);
  assert.ok(Math.abs(left.rotation) > 3);
  assert.ok(Math.abs(right.rotation) > 3);
  for (const bird of [left, right]) {
    const body = bird.getChildByLabel('pelvis');
    if (!body) throw new Error('Missing pelvis');
    for (const leg of ['near', 'far']) {
      const foot = bird.getChildByLabel(leg);
      if (!foot) throw new Error('Missing leg');
      const fromBelly =
        (foot.y - body.y) * Math.cos(body.rotation) -
        (foot.x - body.x) * Math.sin(body.rotation);
      assert.ok(Math.abs(fromBelly - 14) < 0.0001);
    }
  }
  advance(65);
  assert.deepEqual(sounds, ['beaks']);
  assert.equal(pair.destroyed, true);
});

void test('a second foot at the last legal kiss tick still wins after 29 ticks of suspense', async (t) => {
  const { pair, play, advance } = await date(t);
  play('L');
  advance(28);
  assert.equal(pair.getChildByLabel('rebound date')?.visible, false);
  const last = play('R');
  assert.equal(last.find((e) => e.type === 'jackpot')?.prize, 'kiss');
  advance(42);
  assert.equal(pair.getChildByLabel('lovebirds')?.visible, true);
  assert.equal(pair.getChildByLabel('rebound date')?.visible, false);
});

void test('a single hit bends the fence post at the beak and gives the opposite bird an escape', async (t) => {
  const { pair, play, advance, left, right } = await date(t);
  play('R');
  advance(60);
  const post = pair.getChildByLabel('rebound date');
  if (!post) throw new Error('Missing post');
  assert.equal(post.visible, true);
  const touch =
    post.x + 12 * Math.cos(post.rotation) + 74 * Math.sin(post.rotation);
  assert.ok(Math.abs(right.x - touch) < 0.01);
  assert.ok(left.x < -160);
  assert.ok(post.rotation < -0.08);
  advance(120);
  assert.equal(pair.destroyed, true);
});

void test('both missed jaws send both birds off the rail without a jackpot or post', async (t) => {
  const { pair, advance, left, right, sounds } = await date(t);
  advance(89);
  assert.equal(pair.getChildByLabel('rebound date')?.visible, false);
  assert.equal(pair.getChildByLabel('lovebirds')?.visible, false);
  assert.ok(left.x < -168);
  assert.ok(right.x > 168);
  advance(120);
  assert.deepEqual(sounds, []);
  assert.equal(pair.destroyed, true);
});
