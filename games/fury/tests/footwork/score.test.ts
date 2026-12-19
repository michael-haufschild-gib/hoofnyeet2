import assert from 'node:assert/strict';
import test from 'node:test';
import { FOOTWORK } from '../../src/sim/footwork';
import { commandShow } from '../../src/sim/types/command';

void test('fifty physical scores fit the performance window with only two full-field finales', () => {
  const unique = new Set<string>();
  const top = [];
  const tiers = [0, 0, 0, 0, 0];
  for (const figure of FOOTWORK) {
    const { code } = figure;
    const show = commandShow(code);
    assert.ok(show.ticks >= 168 && show.ticks <= 264, code);
    assert.equal(show.ticks, (show.strikes.at(-1)?.tick ?? -10) + 1, code);
    const tier = show.tier;
    tiers[tier - 1] = (tiers[tier - 1] ?? 0) + 1;
    let last = -1;
    let scheduled = 0;
    for (const pulse of show.strikes) {
      assert.ok(Number.isInteger(pulse.tick) && pulse.tick > last, code);
      assert.ok(pulse.reach >= 120 && pulse.reach <= 420, code);
      assert.ok(
        pulse.count === 'all' ||
          (Number.isInteger(pulse.count) && pulse.count >= 1),
        code,
      );
      last = pulse.tick;
      if (pulse.count === 'all') top.push(code);
      else scheduled += pulse.count;
    }
    if (tier === 5) assert.equal(show.limit, 'all');
    else {
      assert.equal(show.limit, tier + 2, code);
      assert.equal(scheduled, show.limit, code);
    }
    unique.add(JSON.stringify(show.strikes));
  }
  assert.equal(unique.size, 50);
  assert.deepEqual(tiers, [4, 10, 18, 16, 2]);
  assert.deepEqual(top, ['LRXLL.RX', 'LRXRR.RX']);
});

void test('the single stomp and the mercenary deliver simultaneous and sweeping attacks on their advertised ticks', () => {
  assert.deepEqual(commandShow('LLRR.LLR').strikes, [
    { tick: 179, side: -1, reach: 390, count: 4 },
  ]);
  assert.deepEqual(
    commandShow('LLXRR.RX').strikes.map((s) => [s.tick, s.side, s.count]),
    [
      [54, -1, 1],
      [70, -1, 1],
      [86, -1, 1],
      [159, 1, 1],
      [175, 1, 1],
      [191, 1, 1],
    ],
  );
  assert.equal(commandShow('LRXLL.RX').ticks, 252);
  assert.equal(commandShow('LRXRR.RX').ticks, 264);
});
