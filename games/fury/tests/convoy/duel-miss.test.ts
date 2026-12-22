import assert from 'node:assert/strict';
import test from 'node:test';
import { fitLayout } from '../../src/view/stage';
import { knockoutScreen } from '../interval/knockout';
import { findPerformer } from '../headliners/rehearsal';
import { playButtons } from '../combat/entrants';
import { pressStage, returnStage } from './press-stage';

void test('a missed double lunge sends both bosses back from their compressed poses without skipping the first stride', (t) => {
  for (const span of [290, 500]) {
    const stage = pressStage(t, 42, span);
    const { s, cast, pony, a, b, first, last } = stage;
    for (let i = 0; i < 300 && !cast.blows.held(a.uid); i++) {
      const events = playButtons(s);
      stage.dispatch(events);
      for (const ev of events)
        if (ev.type === 'bonk') cast.contact(pony, s, ev);
      stage.draw();
    }
    stage.advance(6);
    assert.equal(cast.blows.held(a.uid), true);
    assert.equal(cast.blows.held(b.uid), true);
    const start = [first, last].map(({ x, y }) => ({ x, y }));
    stage.advance(1);
    assert.equal(cast.blows.held(a.uid), false);
    assert.equal(cast.blows.held(b.uid), false);
    for (const [i, view] of [first, last].entries()) {
      const from = start[i];
      if (!from) assert.fail('missing impact');
      const stride = Math.hypot(view.x - from.x, view.y - from.y);
      assert.ok(stride > 0 && stride < 18);
      assert.ok(Math.abs(view.y - from.y) < 5);
    }
    stage.advance(16);
    const perch = span === 290 ? 209 : 250;
    assert.equal(Math.round(first.x * a.side), perch);
    assert.equal(Math.round(last.x * b.side), perch);
  }
});

void test('every 12 Hz draw offset catches the cart and the cuckoo clamped together before tick sixty', (t) => {
  for (let offset = 0; offset < 10; offset++) {
    const { first, last, lane, strike, advance, remains, checks } = pressStage(
      t,
      37,
      offset % 2 ? 418 : 290,
    );
    strike('both');
    const tub = findPerformer(first, 'tub');
    const bell = findPerformer(last, 'bells');
    if (offset) advance(offset);
    for (let frame = 0; frame < 5; frame++) advance(10);
    assert.equal(remains.length, 0);
    for (const point of [
      lane.toLocal({ x: 112, y: 1 }, tub),
      lane.toLocal({ x: 72, y: 10 }, bell),
    ]) {
      assert.ok(Math.hypot(point.x, point.y + 148) < 0.01, 'offset ' + offset);
    }
    advance(10 - offset);
    assert.equal(remains.length, 13);
    assert.deepEqual([...new Set(checks)], [60]);
  }
});

type Press = ReturnType<typeof pressStage>;

function checkArms(stage: Pick<Press, 'lane'>, side: -1 | 1) {
  const { lane } = stage;
  const jaw = lane.getChildrenByLabel('meat press').find((j) => j.x * side > 0);
  const lock = lane.getChildByLabel('press lock');
  if (!jaw || !lock) assert.fail('missing catch at the defeated corner');
  assert.ok(lock.visible && lock.zIndex > 3.1 && lock.zIndex < 6);
  const [high, low] = lock.children;
  if (!high || !low) assert.fail('missing cross arms');
  const base = lane.toLocal({ x: 0, y: 0 }, low);
  const stud = lane.toLocal({ x: 23, y: 81 }, jaw);
  assert.ok(Math.hypot(base.x - stud.x, base.y - stud.y) < 0.01);
  const a = lane.toLocal({ x: 140, y: 0 }, high);
  const b = lane.toLocal({ x: 140, y: 0 }, low);
  assert.ok((stud.x - b.x) * side > 88 && b.x * side > 85);
  assert.ok(Math.abs(a.x - b.x) < 6 && a.y > b.y + 58);
  return lock;
}

void test('a separated knockout folds the captured shoulder over crossed steel before the next charge', (t) => {
  for (const level of [47, 57, 77, 92]) {
    const stage = pressStage(t, level);
    const { b, lane, last, show } = stage;
    stage.strike('last');
    stage.advance(6);
    assert.equal(lane.getChildByLabel('press lock'), null);
    stage.advance(14);
    const lock = checkArms(stage, b.side);
    stage.advance(10);
    assert.ok(last.rotation * b.side < -0.14);
    assert.equal(checkArms(stage, b.side), lock);
    assert.equal(stage.cast.headliner(stage.a.uid), stage.first);
    assert.equal(stage.pressSights.length, 0);
    show.stage.layout = fitLayout(knockoutScreen(568, 320));
    stage.advance(5);
    assert.equal(checkArms(stage, b.side), lock);
    stage.strike('first');
    stage.advance(16);
    assert.equal(lock.visible, false);
    stage.advance(62);
    assert.equal(lock.destroyed, true);
    assert.equal(stage.pressSights.length, 1);
  }
});

void test('an instant double knockout leaves both costumes clear for the crash with no false restraint', (t) => {
  const stage = pressStage(t, 77, 418);
  stage.strike('both');
  stage.advance(30);
  assert.equal(stage.lane.getChildByLabel('press lock'), null);
  assert.equal(stage.pressSights.length, 1);
  assert.ok(stage.first.x * stage.a.side > 0);
});

void test('the first return crosses the field before the press locks on and death releases both arms', (t) => {
  const stage = returnStage(t);
  const { s, a, lane } = stage;
  const shot = s.enemies.find((e) => e.kind === 'shot' && e.owner === a.uid);
  if (!shot) assert.fail('missing round');
  while (shot.d > 98 && s.enemies.includes(shot)) stage.advance(1);
  a.hp = 1;
  stage.dispatch(playButtons(s, shot.side === -1 ? 'L' : 'R'));
  stage.draw();
  stage.advance(24);
  assert.equal(lane.getChildByLabel('press lock'), null);
  stage.advance(16);
  const lock = checkArms(stage, a.side);
  s.phase = 'dead';
  stage.draw();
  assert.equal(lock.destroyed, true);
  assert.equal(lane.getChildrenByLabel('meat press').length, 0);
});

void test('a low spoon and a high bell both leave the arrested face clear of the lock and scoreboard at twelve frames per second', (t) => {
  const layout = fitLayout(knockoutScreen(568, 320));
  for (const [level, name, x, y] of [
    [37, 'beak', 6, -41],
    [47, 'face', -11, 4],
    [57, 'lick', -8, -56],
    [77, 'cap', -54, 3],
    [92, 'admiral', -13, -4],
  ] as const) {
    const stage = pressStage(t, level, 418);
    stage.show.stage.layout = layout;
    stage.strike('last');
    const face = findPerformer(stage.last, name);
    stage.advance(10);
    for (let i = 0; i < 4; i++) {
      stage.advance(10);
      const held = checkArms(stage, stage.b.side);
      const eye = stage.lane.toLocal({ x, y }, face);
      assert.ok(eye.y < held.y - 100, name);
      assert.ok(
        layout.ground + eye.y * layout.zoom > layout.board.bottom,
        name,
      );
    }
  }
});

void test('the captured chef keeps his spoon below his eye through the other boss’s next charge', (t) => {
  const stage = pressStage(t, 57);
  stage.strike('last');
  const face = findPerformer(stage.last, 'lick');
  const spoon = findPerformer(stage.last, 'spoon');
  for (const dt of [20, 10, 20, 40]) {
    stage.advance(dt);
    const bowl = face.toLocal({ x: -137, y: -14 }, spoon);
    assert.ok(bowl.y > -16, 'Spoon across the chef’s face');
    assert.ok(Math.hypot(bowl.x + 8, bowl.y + 56) > 64);
  }
});
