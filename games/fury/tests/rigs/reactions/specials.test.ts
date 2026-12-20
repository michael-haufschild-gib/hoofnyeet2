import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { startRampage } from '../../../src/sim/combat/slay';
import { SPECIAL_TICKS } from '../../../src/sim/combat/special';
import { STEP } from '../../../src/sim/tuning';
import {
  CLUCK_AT,
  SPECIAL_POOL,
  specialCost,
  type SpecialId,
} from '../../../src/sim/types/special';
import { marchingSheep } from '../../combat/entrants';
import { ponyRing } from '../pony-ring';
import { shoeTip } from '../shoe-tip';

const FINAL: Record<SpecialId, string> = {
  quake: 'face:spiral',
  dung: 'face:cackle',
  copter: 'face:spiral',
  trojan: 'face:wink',
  napalm: 'face:spiral',
  bovine: 'face:smirk',
  runaway: 'face:purse',
  gavel: 'face:shades',
  cluck: 'face:grin',
  orbital: 'face:wink',
};

function closing(t: TestContext, moveId: SpecialId) {
  const uses = CLUCK_AT + 2;
  const { pony, state, step, draw } = ponyRing(t);
  state.stop = 20;
  state.tally.orbitalAt = CLUCK_AT - 1;
  state.tally.drawnSpecial = moveId;
  state.tally.hits = (uses + 1) * specialCost(state.stop);
  state.tally.lastSpecial = { uses, atHit: uses * specialCost(state.stop) };
  step('S');
  const move = state.meter.special;
  if (!move) assert.fail('Missing special');
  const end = move.startTick + SPECIAL_TICKS[move.id];
  const head = pony.rig.slotIndex.get('head') ?? -1;
  const face = () => {
    draw();
    return pony.rig.attachments[pony.pose.attachment[head] ?? -1];
  };
  while (state.step < end - 21) step();
  draw();
  while (state.step < end - 4) step();
  return { pony, state, step, face, end, id: move.id };
}

void test('a split after 18 missed ticks keeps both shoes planted and the special face through its last active tick', (t) => {
  const played = new Set<SpecialId>();
  for (const moveId of SPECIAL_POOL) {
    const { pony, state, step, face, end, id } = closing(t, moveId);
    assert.equal(id, moveId);
    played.add(id);
    marchingSheep(state, state.time + STEP, -1);
    marchingSheep(state, state.time + STEP, 1);
    const events = step('L', 'R');
    assert.equal(events.filter((ev) => ev.type === 'kick').length, 2);
    pony.strike(-1, -76, -48, state.time);
    pony.strike(1, 80, -52, state.time);
    for (let tick = end - 3; tick <= end + 3; tick++) {
      assert.equal(face(), tick < end ? FINAL[id] : 'face:strain');
      const left = shoeTip(pony, -1);
      const right = shoeTip(pony, 1);
      assert.ok(Math.hypot(left.x + 76, left.y + 48) < 0.01);
      assert.ok(Math.hypot(right.x - 80, right.y + 52) < 0.01);
      step();
    }
  }
  assert.deepEqual([...played].sort(), Object.keys(FINAL).sort());
});

void test('a hit interrupts the last Assquake frames while earned shades and a kiss resume on release', (t) => {
  for (const reward of ['hit', 'rampage', 'kiss'] as const) {
    const { pony, state, step, face, end } = closing(t, 'quake');
    if (reward === 'hit')
      pony.hurt(state, {
        type: 'hurt',
        uid: 9,
        side: 1,
        actor: 'sheep',
        hearts: 2,
      });
    else if (reward === 'rampage') startRampage(state, 2);
    else
      pony.celebrate(state, {
        type: 'jackpot',
        prize: 'kiss',
        x: 0,
        y: 0,
        coins: 5,
      });
    while (state.step < end) {
      assert.equal(face(), reward === 'hit' ? 'face:singed' : 'face:spiral');
      step();
    }
    const released = {
      hit: 'face:singed',
      rampage: 'face:shades',
      kiss: 'face:smitten',
    };
    assert.equal(face(), released[reward]);
  }
});
