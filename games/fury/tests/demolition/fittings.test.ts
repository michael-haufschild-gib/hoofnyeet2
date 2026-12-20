import assert from 'node:assert/strict';
import test from 'node:test';
import { demolitionSeam } from '../../src/sim/demolition';
import { theatre } from '../support/theatre';
import { scrapRing } from './target-ring';

void test('the front wheel clears the bonnet at its peak, bounces on the deck and rolls back from the rail', async (t) => {
  const { target, round, strike, elapsed } = await scrapRing(t, 15);
  while (round.damage < demolitionSeam(round)) strike();
  const wheel = target.view.getChildByLabel('wheel', true);
  if (!wheel) assert.fail('no front wheel');
  assert.ok(wheel.x > -80 && wheel.x < -39);
  const at = elapsed();
  target.pose(at + 36);
  assert.ok(wheel.x < -128 && wheel.y < -96, 'apex ' + wheel.x + ',' + wheel.y);
  target.pose(at + 72);
  const before = wheel.rotation;
  assert.ok(wheel.y < -31);
  target.pose(at + 79);
  assert.ok(wheel.y > -27);
  assert.ok(wheel.x < -215);
  const rim = wheel.rotation;
  assert.ok(rim < before);
  target.pose(at + 93);
  assert.ok(wheel.y < -30);
  assert.ok(wheel.rotation > rim);
  target.pose(at + 210);
  const parked = [wheel.x, wheel.y, wheel.rotation];
  assert.ok(wheel.x > -214 && wheel.x < -166);
  assert.ok(Math.abs(wheel.y + 22) < 0.6);
  target.pose(at + 210);
  assert.deepEqual([wheel.x, wheel.y, wheel.rotation], parked);
});

void test('loose fittings settle on their painted edges in both tours even after a missed landing frame', async (t) => {
  const art = theatre(t, 864, 576);
  const labels = [
    [15, 'door', 46],
    [30, 'wing', 41],
    [30, 'nozzle', 29.5],
    [60, 'flap', 31],
    [90, 'flag', 22],
    [90, 'shell', 35],
    [105, 'key', 30.5],
    [105, 'crust', 26],
    [120, 'screen', 48],
  ] as const;
  for (const [level, name, radius] of labels) {
    for (const offset of [0, 120]) {
      const { round, target, elapsed, strike } = await scrapRing(
        t,
        level + offset,
        art,
      );
      while (round.damage < 3 * demolitionSeam(round)) strike();
      const part = target.view.getChildByLabel(name, true);
      if (!part) assert.fail(name);
      target.pose(elapsed() + 246);
      assert.equal(part.visible, true);
      assert.ok(Math.abs(part.y + radius) < 1, name + ' height ' + part.y);
      assert.ok(
        Math.abs(Math.sin(2 * part.rotation)) < 0.03,
        name + ' angle ' + part.rotation,
      );
    }
  }
});
