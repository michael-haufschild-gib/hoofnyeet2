import assert from 'node:assert/strict';
import test from 'node:test';
import { barrelBout, bossBout } from '../combat/late-cast';
import { playButtons } from '../combat/entrants';
import { stepOnce } from '../support/fury-bot';
import { kickable } from '../../src/sim/combat/kick';
import { PERCH } from '../../src/sim/combat/blast';
import type { FuryState } from '../../src/sim/types/types';

function opening(s: FuryState) {
  const entry = s.step;
  const lanes = s.enemies
    .filter((e) => e.kind === 'boss')
    .map((e) => ({
      principal: e,
      hands: 0,
      deadline: 0,
      shape: [e.actor, e.hp, e.side],
    }));
  const byId = new Map(lanes.map((row) => [row.principal.uid, row]));
  for (let i = 1; i <= 460 && lanes.some((lane) => !lane.deadline); i++) {
    const events = stepOnce(s);
    for (const e of s.enemies) {
      if (e.owner) {
        const parent = byId.get(e.owner);
        if (parent) byId.set(e.uid, parent);
      }
      const lane = byId.get(e.uid);
      if (lane && !lane.hands && kickable(s, e, e.side)) lane.hands = i;
    }
    for (const event of events) {
      if (
        event.type !== 'hurt' &&
        event.type !== 'block' &&
        event.type !== 'bonk'
      )
        continue;
      const owner = byId.get(event.uid);
      if (owner && !owner.deadline) owner.deadline = s.step - entry;
    }
  }
  return lanes;
}

void test('the first live contact on each of 376 lanes leaves at least the old warning time and a real reply', () => {
  let doubles = 0;
  const seen = new Set();
  const kinds = new Set();
  const hands = [0, 0];
  for (let stop = 0; stop < 200; stop++) {
    const show = bossBout(stop);
    const barrels = barrelBout(stop);
    const label = 'level ' + (stop + 1);
    assert.deepEqual(show.s.chart, barrels.s.chart, label);
    for (const actor of show.s.enemies) {
      const family = actor.bout?.kind;
      if (family) kinds.add(family);
      if (!family) assert.ok(actor.ammo > 0, label);
      else assert.equal(actor.ammo, 0, label);
    }
    const old = opening(barrels.s);
    const fresh = opening(show.s);
    assert.equal(fresh.length, old.length, label);
    if (fresh.length === 2) doubles++;
    for (const [index, actual] of fresh.entries()) {
      const same = old[index];
      if (!same) assert.fail('missing lane on ' + label);
      const { principal, hands: from, deadline } = actual;
      assert.deepEqual(actual.shape, same.shape, label);
      assert.ok(from > 0 && same.deadline > 0, label);
      assert.ok(
        deadline >= same.deadline,
        principal.actor + ' rushed the opening',
      );
      assert.ok(
        deadline - from >= 50,
        principal.actor + ' gave only ' + (deadline - from),
      );
      seen.add(principal.actor);
      if (principal.side < 0) hands[0] = (hands[0] ?? 0) + 1;
      else hands[1] = (hands[1] ?? 0) + 1;
    }
  }
  assert.equal(doubles, 176);
  assert.equal(seen.size, 37);
  assert.deepEqual(hands, [186, 190]);
  assert.deepEqual(
    kinds,
    new Set([
      'box',
      'cart',
      'hatch',
      'pan',
      'second',
      'suit',
      'tower',
      'wheel',
    ]),
  );
});

function press(s: FuryState) {
  const lead = s.enemies[0];
  if (!lead) assert.fail('missing lead');
  s.pony.invuln = s.time + 12;
  for (let i = 0; i < 830; i++) {
    const calls = stepOnce(s).filter((e) => e.type === 'windup');
    if (calls.length !== 2) continue;
    assert.equal(calls[0]?.at, calls[1]?.at);
    for (const e of s.enemies) {
      if (e.kind !== 'boss') continue;
      if (e.path.type !== 'lunge') assert.fail('no live elbow');
      assert.ok(e.at - s.time - e.path.span >= 0.22 - 1e-6);
      assert.equal(e.d, PERCH);
    }
    for (let n = 0; n < 170 && !kickable(s, lead, lead.side); n++) stepOnce(s);
    return;
  }
  assert.fail('No press on level ' + (s.stop + 1));
}

void test('a two-thumb answer on the first shared lunge scores on both sides even if the first kick spills a partner', () => {
  for (const level of [37, 42, 47, 52, 57, 62, 67]) {
    const { s } = bossBout(level - 1);
    press(s);
    const pair = s.enemies.filter((e) => e.kind === 'boss');
    for (let n = 0; n < 28 && pair.some((e) => !kickable(s, e, e.side)); n++)
      stepOnce(s);
    const hp = pair.map((e) => e.hp);
    const contacts = playButtons(s, 'L', 'R').filter(
      (e) => e.type === 'hit' && e.kind === 'boss',
    );
    assert.equal(contacts.length, 2, 'level ' + level);
    for (const [slot, e] of pair.entries()) assert.ok(e.hp < (hp[slot] ?? 0));
  }
});
