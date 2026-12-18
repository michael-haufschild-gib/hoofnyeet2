import assert from 'node:assert/strict';
import test from 'node:test';
import { stepContacts } from '../../src/sim/combat/contact';
import { resolveTap } from '../../src/sim/combat/kick';
import { stepMissiles } from '../../src/sim/combat/missiles';
import { enlist } from '../../src/sim/combat/scripts';
import { startRampage } from '../../src/sim/combat/slay';
import { createFury } from '../../src/sim/sim';
import { CONTACT, STRIKE } from '../../src/sim/tuning';
import type { FuryState } from '../../src/sim/types/types';

/** Two arrivals close enough to touch or be hit in one step. */
function pair(s: FuryState, at: number) {
  const spawn = () =>
    enlist(s, {
      at,
      side: 1,
      kind: 'grunt',
      actor: 'sheep',
      v: 200,
      hp: 1,
      flips: 0,
      ammo: 0,
      cloak: false,
      wait: false,
      size: 1,
      path: { type: 'march' },
      next: 0,
      owner: 0,
      crossed: false,
      count: 0,
    });
  const first = spawn();
  const second = spawn();
  s.events.length = 0;
  return { first, second };
}

void test('Spikes sets off the second bomber once without bouncing its corpse', () => {
  const s = createFury({ seed: 5, perks: ['spikes'] });
  const { first, second } = pair(s, -0.25);
  assert.ok(first.d <= CONTACT);
  second.kind = 'bomber';
  stepContacts(s);
  assert.equal(s.tally.hurts, 1);
  assert.equal(s.tally.kills, 1);
  assert.equal(s.events.find((e) => e.type === 'kill')?.uid, second.uid);
  assert.equal(s.events.filter((e) => e.type === 'blast').length, 3);
  assert.equal(s.events.filter((e) => e.type === 'bonk').length, 0);
});

void test('a tin hat surviving the Spikes blast still rebounds during mercy', () => {
  const s = createFury({ seed: 5, perks: ['spikes'] });
  const { second } = pair(s, -0.25);
  second.hard = true;
  stepContacts(s);
  assert.equal(s.tally.hurts, 1);
  assert.equal(s.tally.kills, 0);
  assert.deepEqual(
    s.events.filter((e) => e.type === 'bonk'),
    [{ type: 'bonk', uid: second.uid, side: 1 }],
  );
});

void test('a volatile Rampage kicks and launches both live targets before either blast', () => {
  const s = createFury({ seed: 11 });
  const { first, second } = pair(s, 0);
  s.muts = ['volatile'];
  startRampage(s, 9);
  resolveTap(s, first.side);
  assert.equal(s.tally.kills, 2);
  assert.deepEqual(
    s.missiles.map((m) => m.uid),
    [first.uid, second.uid],
  );
  assert.deepEqual(
    s.events.map((e) => e.type),
    [
      'rampage',
      'kick',
      'hit',
      'kill',
      'launch',
      'hit',
      'kill',
      'launch',
      'blast',
      'blast',
    ],
  );
});

void test('bowling into two bombs leaves a piercing drive its charge for the next living victim', () => {
  const s = createFury({ seed: 7 });
  const { first, second } = pair(s, 0);
  first.kind = 'bomber';
  second.kind = 'bomber';
  s.missiles.push({
    uid: 3,
    kind: 'drive',
    side: 1,
    d: STRIKE - 5,
    end: 400,
    pierce: 2,
    chain: 1,
    big: false,
    bounced: false,
    actor: 'sheep',
  });
  stepMissiles(s);
  assert.equal(s.tally.kills, 2);
  assert.equal(s.events.filter((e) => e.type === 'blast').length, 2);
  assert.deepEqual(
    s.missiles.map((m) => [m.pierce, m.chain]),
    [[1, 2]],
  );
});
