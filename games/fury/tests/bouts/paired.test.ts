import assert from 'node:assert/strict';
import test from 'node:test';
import { defaultFurySave } from '../../src/save/save';
import type { FuryAction } from '../../src/sim/def';
import { createFury } from '../../src/sim/sim';
import { STEP } from '../../src/sim/tuning';
import type { Enemy, FuryState } from '../../src/sim/types/types';
import { optionsFor, planRun } from '../../src/ui/selection';
import { playButtons } from '../combat/entrants';
import { bossBout } from '../combat/late-cast';
import { perfectBot, playFury, stepOnce } from '../support/fury-bot';

function closePress(s: FuryState, host: Enemy, guest: Enemy) {
  const jaws = [host, guest].map((e) => ({ e, hp: e.hp, closed: false }));
  const arrivals: number[] = [];
  const stops: number[] = [];
  const end = host.at + 0.35;
  while (s.time < end) {
    const events = stepOnce(s);
    for (const jaw of jaws) {
      const { e } = jaw;
      const receipts = events.filter(
        (ev) =>
          (ev.type === 'bonk' && ev.uid === e.uid) ||
          (ev.type === 'gadget' && ev.target === e.uid),
      );
      const [receipt] = receipts;
      const loss = receipt?.type === 'gadget' ? 1 : 0;
      assert.equal(e.hp, jaw.hp - loss, 'unmatched damage on ' + e.actor);
      if (!receipt) {
        if (!jaw.closed) assert.equal(e.path.type, 'lunge', 'lost ' + e.actor);
        continue;
      }
      assert.equal(receipts.length, 1, 'duplicate contact on ' + e.actor);
      assert.equal(jaw.closed, false, 'second contact on ' + e.actor);
      assert.equal(e.path.type, 'hold', e.actor + ' failed to retreat');
      jaw.closed = true;
      jaw.hp = e.hp;
      if (receipt.type === 'gadget') {
        assert.ok(receipt.id === 'coil' || receipt.id === 'cod');
        stops.push(s.step);
      } else arrivals.push(s.step);
    }
  }
  assert.equal(
    arrivals.length + stops.length,
    2,
    'missing jaw on ' + (s.stop + 1),
  );
  const [stopped] = stops;
  if (stopped !== undefined) {
    const [arrival] = arrivals;
    assert.ok(
      arrival !== undefined && stopped < arrival,
      'missing partner after interception',
    );
    return false;
  }
  assert.equal(arrivals[0], arrivals[1]);
  return true;
}

void test('all thirty pairs through level 200 meet on the same tick through seven charges unless a gadget intercepts one jaw', () => {
  let charges = 0;
  let matched = 0;
  for (let level = 37; level <= 200; level += 5) {
    if (level % 12 === 0) continue;
    const { s, host } = bossBout(level - 1);
    const guest = s.enemies[1];
    if (guest?.kind !== 'boss') assert.fail('No partner on ' + level);
    s.pony.invuln = s.time + 40;
    let count = 0;
    for (let tick = 0; tick < 2600 && count < 7; tick++) {
      const events = stepOnce(s);
      if (!s.duel || events.filter((ev) => ev.type === 'windup').length !== 2)
        continue;
      if (host.path.type !== 'lunge' || guest.path.type !== 'lunge')
        assert.fail('missing joint charge');
      assert.equal(host.at, guest.at);
      assert.equal(host.v, guest.v);
      const longest = Math.max(host.path.span, guest.path.span);
      assert.equal(host.v, (250 - 92) / longest);
      if (closePress(s, host, guest)) matched++;
      count++;
      charges++;
    }
    assert.equal(count, 7, 'level ' + level);
  }
  assert.equal(charges, 210);
  assert.equal(matched, 173);
});

function firstSqueeze(s: FuryState, free: boolean) {
  for (let tick = 0; tick < 440; tick++) {
    const keys: FuryAction[] = [];
    if (free) perfectBot(s, (key) => keys.push(key));
    const events = playButtons(s, ...keys);
    if (s.duel && events.filter((e) => e.type === 'windup').length === 2)
      return;
  }
  assert.fail('No press');
}

function lastChance(open: FuryState, keys: FuryAction[]) {
  const s = structuredClone(open);
  const a = s.enemies.find((e) => e.kind === 'boss');
  if (!a) assert.fail('no headliner');
  const at = Math.ceil(a.at / STEP - 1e-7);
  const result = [];
  while (s.step < at + 42) {
    const reply = s.step === at + 33 ? keys : [];
    for (const e of playButtons(s, ...reply)) {
      if (e.type === 'hit' && e.kind === 'boss')
        result.push(['hit', e.uid, s.step - at]);
      if (e.type === 'hurt' || e.type === 'bonk')
        result.push([e.type, e.uid, s.step - at]);
    }
  }
  return result;
}

void test('either boot works in the last part of the uppercut, a missed press costs one heart and the second can save both lanes', () => {
  const { s } = bossBout(41);
  s.pony.invuln = s.time + 10;
  firstSqueeze(s, false);
  s.pony.invuln = 0;
  assert.deepEqual(lastChance(s, []), [
    ['hurt', 1, 37],
    ['bonk', 2, 37],
  ]);
  assert.deepEqual(lastChance(s, ['R']), [
    ['hit', 1, 34],
    ['hurt', 2, 37],
  ]);
  assert.deepEqual(lastChance(s, ['L']), [['hit', 2, 34]]);
  assert.deepEqual(lastChance(s, ['R', 'L']), [
    ['hit', 1, 34],
    ['hit', 2, 34],
  ]);
  assert.deepEqual(lastChance(s, ['L', 'R']), [
    ['hit', 2, 34],
    ['hit', 1, 34],
  ]);
});

void test('a real level 42 plays every wave before the paired late reply lands on both actual actors', () => {
  const save = defaultFurySave();
  const s = createFury(optionsFor(planRun({ freeLevel: 42 }, save, 11), save));
  playFury(s, (state) => state.phase === 'boss');
  firstSqueeze(s, true);
  const actors = s.enemies.filter((e) => e.kind === 'boss');
  assert.deepEqual(
    actors.map((e) => e.actor),
    ['toasterBoss', 'blender'],
  );
  assert.deepEqual(
    lastChance(s, ['L', 'R']),
    actors
      .slice()
      .reverse()
      .map((e) => ['hit', e.uid, 34]),
  );
});
