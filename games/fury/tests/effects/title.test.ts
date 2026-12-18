import test from 'node:test';
import assert from 'node:assert/strict';
import { REEL, titleTake } from '../../src/ui/matinee/take';

void test('the title kick sends the fleece onto Buttercup and drops the daisy where the lamb can reach it', () => {
  const first = titleTake(0);
  assert.deepEqual(first.wool, first.lamb.chest);
  assert.equal(first.flower.x, first.lamb.mouth.x);
  assert.equal(first.flower.y, first.lamb.mouth.y);
  assert.equal(titleTake(5).pony.crouch, 1);
  const kicked = titleTake(5.6);
  assert.equal(kicked.pony.buck, 1);
  assert.equal(kicked.lamb.naked, 1);
  assert.ok(kicked.wool.y < kicked.lamb.head.y);
  const wig = titleTake(8);
  assert.equal(wig.worn, 1);
  assert.ok(wig.wool.y < wig.pony.head.y);
  assert.equal(wig.flower.x, 758);
  assert.equal(wig.flower.y, 525);
  assert.deepEqual(titleTake(17).flower, wig.flower);
  const recovered = titleTake(20);
  assert.equal(recovered.flower.x, recovered.lamb.mouth.x);
  assert.equal(recovered.flower.y, recovered.lamb.mouth.y);
});

void test('the lamb snags the wool with its eye and reels both home before the cartoon repeats', () => {
  const mad = titleTake(10.4);
  assert.equal(mad.lamb.mad, 1);
  assert.deepEqual(mad.eye, mad.lamb.eye);
  const hooked = titleTake(14);
  assert.ok(hooked.eye.x < hooked.lamb.eye.x - 300);
  assert.ok(
    Math.hypot(hooked.eye.x - hooked.wool.x, hooked.eye.y - hooked.wool.y) < 80,
  );
  const home = titleTake(17.5);
  assert.deepEqual(home.eye, home.lamb.eye);
  assert.equal(home.wool.x, home.lamb.chest.x);
  assert.equal(home.wool.y, home.lamb.chest.y);
  assert.equal(home.lamb.naked, 0);
  assert.deepEqual(titleTake(REEL), titleTake(0));
});
