import assert from 'node:assert/strict';
import test from 'node:test';
import { findPerformer } from '../headliners/rehearsal';
import { playButtons } from '../combat/entrants';
import { pressStage } from './press-stage';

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
