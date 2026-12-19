import assert from 'node:assert/strict';
import test from 'node:test';
import { gadgetsFor, gadgetPeriod } from '../../src/sim/gear/gadgets';
import { perkName, perkOffer } from '../../src/sim/gear/perks';
import { PERK_IDS, GADGETS, isGadget } from '../../src/sim/types/perk-ids';

void test('each machine can upgrade twice, leaves the pool at MK3 and appears as a single piece of gear', () => {
  const held = [...PERK_IDS];
  for (const mark of [2, 3]) {
    const offer = perkOffer(held, () => 0, PERK_IDS.length);
    assert.deepEqual(offer, GADGETS);
    const before = gadgetsFor(held);
    held.push(...offer);
    const after = gadgetsFor(held);
    assert.deepEqual(
      after.map((g) => g.id),
      GADGETS,
    );
    for (const gadget of after) {
      const prior = before.find((g) => g.id === gadget.id);
      if (!prior) assert.fail('Missing original ' + gadget.id);
      assert.equal(gadget.level, mark);
      assert.equal(
        perkName(gadget.id, mark),
        perkName(gadget.id, 1) + ' MK' + mark,
      );
      assert.ok(gadgetPeriod(gadget) < gadgetPeriod(prior));
    }
  }
  assert.deepEqual(
    perkOffer(held, () => 0),
    [],
  );
  assert.deepEqual(
    held.filter((id) => !isGadget(id)),
    PERK_IDS.filter((id) => !isGadget(id)),
  );
});
