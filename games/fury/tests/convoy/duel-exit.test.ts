import assert from 'node:assert/strict';
import test from 'node:test';
import { wound } from '../../src/sim/combat/blast';
import { STEP } from '../../src/sim/tuning';
import { fitLayout } from '../../src/view/stage';
import { knockoutScreen } from '../interval/knockout';
import { pressTicket } from '../../src/view/headliners/epitaph';
import { marchingSheep, playButtons } from '../combat/entrants';
import { cuckooMallet, findPerformer } from '../headliners/rehearsal';
import { shoeTip } from '../rigs/shoe-tip';
import { manualPair, pressStage, returnStage } from './press-stage';

function expectBreakup(stage: ReturnType<typeof pressStage>) {
  const { first, last } = stage;
  assert.equal(first.destroyed, false);
  assert.equal(last.destroyed, false);
  stage.advance(1);
  assert.equal(first.destroyed, true);
  assert.equal(last.destroyed, true);
}

function bothShoes({ a, b, cast, pony }: ReturnType<typeof pressStage>) {
  for (const e of [a, b]) {
    const mark = cast.blows.point(e.uid);
    if (!mark) assert.fail('missing real contact');
    const tip = shoeTip(pony, e.side);
    assert.ok(Math.hypot(mark.x - tip.x, mark.y - tip.y) < 0.01);
  }
}

void test('both pistons cock with the first charge and recoil behind the two surviving bosses', (t) => {
  const stage = pressStage(t);
  const { s, a, lane, sounds, cards } = stage;
  const jaws = lane.getChildrenByLabel('meat press');
  const positions = () => jaws.map((j) => Math.round(j.x));
  assert.deepEqual(positions(), [-246, 246]);
  assert.deepEqual(sounds, ['proc-spikes']);
  assert.equal(cards[0]?.title, 'MEAT PRESS!');
  assert.equal(cards[0]?.sub, 'KICK BOTH SIDES');
  if (a.path.type !== 'lunge') assert.fail('missing charge');
  stage.advance(Math.floor((a.at - s.time - a.path.span) / STEP));
  assert.deepEqual(positions(), [-264, 264]);
  stage.strike('both', false);
  bothShoes(stage);
  assert.ok(jaws.every((j) => Math.abs(j.x) < 202));
  stage.advance(32);
  assert.deepEqual(positions(), [-246, 246]);
  assert.equal(s.phase, 'boss');
  assert.deepEqual(stage.pressSights, []);
  assert.equal(sounds.filter((x) => x === 'proc-spikes').length, 1);
});

void test('both live shoes hit the two bosses before one shared close-up breaks them on tick sixty', (t) => {
  const stage = pressStage(t);
  const {
    s,
    pony,
    pressSights,
    first,
    last,
    remains,
    checks,
    sounds,
    blood,
    cards,
    purse,
  } = stage;
  stage.strike('both');
  assert.equal(s.phase, 'clear');
  bothShoes(stage);
  assert.equal(purse.score(s), 0);
  assert.equal(purse.balance(s), 0);
  assert.deepEqual(pressSights, [[0, -148]]);
  stage.advance(12);
  bothShoes(stage);
  stage.advance(30);
  assert.ok(pony.eye && pony.eye.y > -60);
  for (const side of [-1, 1] as const)
    for (const trail of [true, false])
      assert.ok(Math.abs(shoeTip(pony, side, trail).y) < 3);
  stage.advance(13);
  const gap = Math.abs(first.x - last.x);
  assert.ok(gap < 121);
  stage.advance(4);
  assert.ok(Math.abs(Math.abs(first.x - last.x) - gap) < 10);
  assert.equal(remains.length, 0);
  expectBreakup(stage);
  assert.equal(remains.length, 13);
  assert.deepEqual([...new Set(checks)], [60]);
  assert.deepEqual(
    blood.slice(-2).map(([x, y, , drops]) => [x, y, drops]),
    [
      [0, -148, 25],
      [0, -148, 36],
    ],
  );
  assert.deepEqual(sounds.slice(-5), [
    'boss-wind',
    'boss-crack',
    'boss-slam',
    'boss-pop',
    'clear',
  ]);
  stage.advance(15);
  assert.equal(sounds.at(-1), 'last-bell');
  stage.advance(13);
  assert.equal(sounds.at(-1), 'loot-coin');
  stage.advance(4);
  assert.equal(sounds.at(-1), 'boss-cheer');
  stage.advance(45);
  assert.equal(purse.balance(s), s.tally.coins);
  assert.equal(purse.score(s), s.tally.score);
  assert.equal(cards.at(-1)?.sub, 'NOW KISS, YOU BASTARDS.');
  assert.equal(stage.heard.filter((x) => x === 'rear').length, 1);
});

void test('the wide-stage cuckoo keeps its beak in frame while its bells meet the opposite flank on either side', (t) => {
  for (const seed of [1, 2]) {
    const stage = pressStage(t, 37, 418, 0, seed);
    const { last, b, lane } = stage;
    stage.strike('both');
    const beak = findPerformer(last, 'beak');
    const bells = findPerformer(last, 'bells');
    stage.advance(45);
    for (const dt of [0, 10, 4]) {
      stage.advance(dt);
      const face = lane.toLocal({ x: 6, y: -41 }, beak);
      assert.ok(face.y > -267 && face.y < -148);
      assert.ok(face.x * b.side > 100 && face.x * b.side < 310);
      if (!dt) continue;
      const joint = lane.toLocal({ x: 72, y: 10 }, bells);
      assert.ok(Math.hypot(joint.x, joint.y + 148) < 0.01);
    }
    stage.advance(1);
    assert.equal(last.destroyed, true);
  }
});

void test('the cuckoo braces above the parasol on both rails even after rotating to portrait mid-crush', (t) => {
  for (const seed of [1, 2]) {
    const { b, lane, first, last, advance, strike, show } = pressStage(
      t,
      37,
      seed === 1 ? 418 : 290,
      0,
      seed,
    );
    strike('both');
    const beak = findPerformer(last, 'beak');
    const bells = findPerformer(last, 'bells');
    advance(40);
    if (seed === 1) assert.equal(last.zIndex, first.zIndex);
    show.stage.layout = fitLayout(knockoutScreen(320, 568));
    for (const dt of [15, 4]) {
      advance(dt);
      const eye = lane.toLocal({ x: 6, y: -41 }, beak);
      const joint = lane.toLocal({ x: 72, y: 10 }, bells);
      assert.ok(eye.x * b.side > 20);
      lane.sortChildren();
      assert.ok(last.zIndex > first.zIndex);
      assert.ok(lane.getChildIndex(last) > lane.getChildIndex(first));
      assert.ok(Math.hypot(joint.x, joint.y + 148) < 0.01);
    }
  }
});

void test('the spare bell clocks the cuckoo then swings clear of its eye before both costumes break apart', (t) => {
  for (const seed of [1, 2]) {
    const stage = pressStage(t, 37, 418, 0, seed);
    stage.strike('both');
    const face = findPerformer(stage.last, 'beak');
    const bell = findPerformer(stage.last, 'spare');
    const hammer = findPerformer(stage.last, 'hammer');
    const centre = () => {
      const box = bell.getLocalBounds();
      const x = box.x + box.width / 2;
      const y = box.y + box.height / 2;
      return face.toLocal({ x, y }, bell);
    };
    stage.advance(24);
    assert.ok(Math.abs(centre().x) < 8);
    assert.ok(Math.abs(centre().y + 61) < 4);
    stage.advance(29);
    assert.ok(centre().x < -40);
    assert.ok(centre().y < -86);
    const pin = face.toLocal({ x: 0, y: 0 }, bell);
    assert.ok(Math.abs(pin.x + 12) < 1);
    const mallet = face.toLocal(cuckooMallet(hammer), hammer);
    assert.ok(mallet.y > 42);
    stage.advance(7);
    assert.equal(stage.remains.length, 13);
  }
});

void test('a separated wide-stage winner takes the first boss off the live roster and keeps its exact costume for the crash', (t) => {
  const stage = pressStage(t, 42, 500, 151557);
  const { a, b, s, cast, first, last, pressSights, purse, awards } = stage;
  stage.strike('first');
  stage.advance(45);
  assert.equal(s.phase, 'boss');
  assert.equal(s.tally.bosses, 1);
  assert.equal(cast.headliner(a.uid), null);
  assert.equal(cast.headliner(b.uid), last);
  assert.equal(first.parent, stage.lane);
  assert.ok(first.x * a.side > 175);
  assert.equal(awards.filter((e) => e.type === 'kill').length, 1);
  assert.deepEqual(pressSights, []);
  const score = s.tally.score;
  stage.strike('last');
  assert.equal(purse.score(s), score);
  stage.advance(59);
  expectBreakup(stage);
  assert.equal(stage.remains.length, 11);
  assert.deepEqual(pressSights, [[0, -148]]);
});

void test('a perfect returning heart reaches the paid boss before the press takes it off the lane', (t) => {
  const stage = returnStage(t);
  const { s, a, first, cast, lane } = stage;
  const shot = s.enemies.find((e) => e.kind === 'shot' && e.owner === a.uid);
  if (!shot) assert.fail('no opening volley');
  while (shot.d > 98 && s.enemies.includes(shot)) stage.advance(1);
  a.hp = 1;
  const events = playButtons(s, shot.side === -1 ? 'L' : 'R');
  stage.dispatch(events);
  stage.draw();
  assert.equal(
    events.filter((e) => e.type === 'kill' && e.cause === 'return').length,
    1,
  );
  stage.advance(7);
  assert.equal(lane.getChildrenByLabel('counter round').length, 1);
  stage.advance(17);
  assert.equal(cast.headliner(a.uid), first);
  stage.advance(1);
  assert.equal(cast.headliner(a.uid), null);
  assert.equal(first.parent, lane);
  assert.deepEqual(stage.sounds.slice(-2), ['smack', 'glove-boing']);
});

void test('a live pig pays once beside the second knockout even if the draw skips the entire crash', (t) => {
  const stage = pressStage(t);
  const { s, b, purse, sounds, cast, lane } = stage;
  stage.strike('first');
  const pig = marchingSheep(s, s.time + 1.4, -1);
  Object.assign(pig, { kind: 'pinata', actor: 'piggy', flips: 3, v: 170 });
  stage.advance(50);
  assert.equal(cast.where(pig.uid)?.h, 120);
  const { score, coins } = s.tally;
  assert.equal(wound(s, b, b.hp, 'special', 'perfect'), true);
  stage.advance(1);
  assert.equal(purse.score(s), score);
  assert.equal(purse.balance(s), coins);
  assert.equal(sounds.filter((x) => x === 'kill-pinata').length, 1);
  stage.advance(88);
  assert.equal(stage.remains.length, 13);
  assert.deepEqual(sounds.slice(-5), [
    'boss-slam',
    'boss-pop',
    'clear',
    'last-bell',
    'loot-coin',
  ]);
  assert.equal(lane.getChildrenByLabel('meat press').length, 0);
  stage.advance(16);
  assert.equal(purse.score(s), s.tally.score);
  assert.equal(purse.balance(s), s.tally.coins);
});

void test('a player who keeps mashing split kicks stays below the crush while both heels still swing', (t) => {
  const stage = pressStage(t, 67);
  const { s, pony } = stage;
  stage.strike('both');
  const kicks = [];
  for (let i = 1; i <= 60; i++) {
    const side = i % 10 === 0 ? 'L' : 'R';
    stage.dispatch(i % 5 ? playButtons(s) : playButtons(s, side));
    stage.draw();
    if (i < 41) continue;
    assert.ok(pony.eye && pony.eye.y > -61);
    kicks.push(shoeTip(pony, 1).y, shoeTip(pony, -1).y);
  }
  assert.ok(Math.min(...kicks) < -68);
  assert.ok(Math.max(...kicks) < 3);
  assert.equal(stage.remains.length, 10);
});

void test('an escort helmet stays over its wearer then tumbles behind both closing pistons and the promoted bosses', (t) => {
  const stage = pressStage(t);
  const { s, a, b, lane, first, last } = stage;
  stage.strike('first');
  const prior = lane.getChildrenByLabel('tin helmet');
  const escort = marchingSheep(s, s.time + 1.4, a.side);
  escort.hard = true;
  stage.advance(45);
  const jaws = lane.getChildrenByLabel('meat press');
  assert.equal(jaws.length, 2);
  const hat = lane
    .getChildrenByLabel('tin helmet')
    .find((v) => !prior.includes(v));
  if (!hat) assert.fail('missing plated escort');
  lane.sortChildren();
  assert.ok(lane.getChildIndex(hat) > lane.getChildIndex(first));
  const angle = hat.rotation;
  assert.equal(wound(s, b, b.hp, 'special', 'perfect'), true);
  stage.advance(1);
  for (let i = 0; i < 9; i++) stage.advance(6);
  lane.sortChildren();
  assert.notEqual(hat.rotation, angle);
  assert.equal(hat.visible, true);
  for (const jaw of jaws) {
    assert.ok(lane.getChildIndex(hat) < lane.getChildIndex(jaw));
    assert.ok(lane.getChildIndex(jaw) < lane.getChildIndex(first));
    assert.ok(lane.getChildIndex(jaw) < lane.getChildIndex(last));
  }
  stage.advance(56);
  assert.equal(hat.destroyed, true);
});

void test('the second boss can still kill the pony and release both jaws without a victory', (t) => {
  const stage = pressStage(t);
  const { s, lane, first, last } = stage;
  stage.strike('first');
  stage.advance(45);
  s.pony.invuln = 0;
  s.pony.hearts = 1;
  for (let i = 0; i < 500 && s.phase === 'boss'; i++) stage.advance(1);
  assert.equal(s.phase, 'dead');
  assert.equal(first.destroyed, true);
  assert.equal(last.destroyed, false);
  assert.equal(lane.getChildrenByLabel('meat press').length, 0);
  assert.deepEqual(stage.pressSights, []);
  assert.deepEqual(stage.remains, []);
});

void test('two ordinary manual kills with full health bosses settle the original purse with one finish', (t) => {
  const clash = 2244;
  const stage = manualPair(t, 42, 11, 500, clash);
  const { s, exits, sounds } = stage;
  assert.equal(s.phase, 'clear');
  assert.equal(s.tally.hurts, 0);
  assert.deepEqual(exits, [
    ['blender', 'kick', 'rail', 2024],
    ['toasterBoss', 'kick', 'clash', clash],
  ]);
  stage.advance(60);
  assert.equal(stage.remains.length, 11);
  assert.equal(sounds.filter((x) => x === 'boss-crack').length, 1);
  assert.equal(sounds.filter((x) => x === 'boss-slam').length, 1);
  assert.deepEqual(stage.pressSights, [[0, -148]]);
});

void test('an original bill and the chimney or solar encores keep their own exits on a reordered tour', (t) => {
  const { s } = pressStage(t);
  for (const level of [1, 8, 10, 12, 24, 72, 122])
    assert.equal(pressTicket({ ...s, stop: level - 1 }), false);
  for (const level of [37, 42, 47, 52, 57, 62, 67])
    assert.equal(pressTicket({ ...s, stop: level - 1 }), true);
  delete s.duel;
  assert.equal(pressTicket(s), false);
});
