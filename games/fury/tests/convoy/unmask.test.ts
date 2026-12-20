import assert from 'node:assert/strict';
import test from 'node:test';
import { findPerformer } from '../headliners/rehearsal';
import { pressStage } from './press-stage';

void test('the marriage proposal and trousers hit both birds then drop below their eyes before the press closes', (t) => {
  for (const span of [290, 418]) {
    const ring = pressStage(t, 52, span);
    ring.strike('both');
    const cap = findPerformer(ring.first, 'cap');
    const letter = findPerformer(ring.first, 'letter');
    const magpie = findPerformer(ring.last, 'magpie');
    const pants = findPerformer(ring.last, 'pants');
    const beak = () => letter.toLocal({ x: -42, y: -29 }, cap);
    const eye = () => pants.toLocal({ x: -20, y: -47 }, magpie);
    ring.advance(28);
    assert.equal(letter.visible, true);
    assert.ok(Math.abs(beak().y) < 40);
    assert.ok(Math.abs(eye().y) < 54);
    ring.advance(22);
    assert.equal(letter.visible, true);
    assert.ok(beak().y < -45);
    assert.ok(eye().x < -40 && eye().y < -38);
    assert.deepEqual(ring.remains, []);
    ring.advance(10);
    assert.equal(ring.remains.length, 10);
    assert.deepEqual([...new Set(ring.checks)], [60]);
  }
});

void test('a lamp chick reappears before the jaws meet and its first victim stays uncovered on the rail', (t) => {
  const ring = pressStage(t, 77);
  ring.strike('last');
  const letter = findPerformer(ring.last, 'letter');
  const cap = findPerformer(ring.last, 'cap');
  ring.advance(22);
  assert.equal(letter.visible, true);
  const face = () => letter.toLocal({ x: -42, y: -29 }, cap);
  assert.ok(Math.abs(face().y) < 40);
  ring.advance(35);
  assert.equal(ring.s.phase, 'boss');
  assert.ok(face().y < -45);
  ring.strike('first');
  const bird = findPerformer(ring.first, 'chick');
  const feather = findPerformer(ring.first, 'ash');
  ring.advance(30);
  assert.equal(feather.visible, true);
  assert.equal(bird.visible, false);
  ring.advance(20);
  assert.equal(feather.visible, false);
  assert.equal(bird.visible, true);
  assert.ok(face().y < -45);
  ring.advance(10);
  assert.deepEqual([...new Set(ring.checks)], [60]);
});

void test('the admiral takes the plunge then pops back out before the opposite waiter arrives', (t) => {
  const ring = pressStage(t, 92, 418);
  ring.strike('both');
  const bowl = findPerformer(ring.last, 'china');
  const head = findPerformer(ring.last, 'admiral');
  const eye = () => bowl.toLocal({ x: -31, y: -16 }, head).y;
  ring.advance(28);
  const dunk = eye();
  assert.ok(dunk > -86);
  ring.advance(22);
  assert.ok(eye() < dunk - 55);
  ring.advance(9);
  assert.ok(eye() < -120);
  assert.equal(ring.last.destroyed, false);
  ring.advance(1);
  assert.equal(ring.last.destroyed, true);
});

void test('the sideways press tips both recovered faces away from the prize without missing their meeting on either side', (t) => {
  for (const seed of [1, 2]) {
    for (const [level, actor, gaze, x, y, edge, dx, dy] of [
      [52, 'first', 'cap', -42, -29, 'stamp', -126, 7],
      [52, 'last', 'magpie', -20, -47, 'chute', -112, 75],
      [77, 'first', 'chick', 18, 43, 'iron', -89, 17],
      [92, 'last', 'admiral', -31, -16, 'gun', -92, 0],
    ] as const) {
      const stage = pressStage(t, level, 418, 0, seed);
      const side = actor === 'first' ? stage.a.side : stage.b.side;
      stage.strike('both');
      const head = findPerformer(stage[actor], gaze);
      const flank = findPerformer(stage[actor], edge);
      for (const dt of [50, 9]) {
        stage.advance(dt);
        const eye = stage.lane.toLocal({ x, y }, head);
        assert.ok(eye.x * side > 77, gaze);
        assert.ok(eye.y > -242 && eye.y < -145, gaze);
        const p = stage.lane.toLocal({ x: dx, y: dy }, flank);
        assert.ok(Math.hypot(p.x, p.y + 148) < 0.01, edge);
      }
    }
  }
});
