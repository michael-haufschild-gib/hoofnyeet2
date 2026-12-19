import assert from 'node:assert/strict';
import test from 'node:test';
import { stepContacts } from '../../src/sim/combat/contact';
import { resolveTap } from '../../src/sim/combat/kick';
import { stepMissiles } from '../../src/sim/combat/missiles';
import { marchingSheep, playButtons } from './entrants';
import { startRampage } from '../../src/sim/combat/slay';
import { createFury } from '../../src/sim/sim';
import { CONTACT, INVULN, STRIKE } from '../../src/sim/tuning';
import type { FuryState } from '../../src/sim/types/types';

/** Two arrivals close enough to touch or be hit in one step. */
function pair(s: FuryState, at: number) {
  const first = marchingSheep(s, at, 1);
  const second = marchingSheep(s, at, 1);
  s.events.length = 0;
  return { first, second };
}

void test('Spikes sets off the second bomber once without bouncing its corpse', () => {
  const s = createFury({ seed: 5, perks: ['spikes'] });
  marchingSheep(s, 0.03, -1);
  resolveTap(s, -1);
  assert.equal(s.tally.hits, 1);
  const before = s.tally.kills;
  const { first, second } = pair(s, -0.27);
  assert.ok(first.d <= CONTACT);
  second.kind = 'bomber';
  stepContacts(s);
  assert.equal(s.tally.hurts, 1);
  assert.equal(s.tally.kills - before, 1);
  assert.equal(s.events.find((e) => e.type === 'kill')?.uid, second.uid);
  assert.equal(s.events.filter((e) => e.type === 'blast').length, 3);
  assert.equal(s.events.filter((e) => e.type === 'bonk').length, 0);
});

void test('Spikes leaves both feet forgiven after a hurt without borrowing any extra beats from Flush', () => {
  const s = createFury({ seed: 5, perks: ['spikes', 'flush'] });
  s.phase = 'wave';
  const { second } = pair(s, -0.27);
  marchingSheep(s, 6, -1);
  const impact = playButtons(s);
  assert.equal(s.tally.hurts, 1);
  assert.equal(impact.find((e) => e.type === 'kill')?.uid, second.uid);
  const help = s.time + INVULN;
  assert.equal(s.pony.invuln, help + s.grid.beat * 3);
  assert.deepEqual(s.pony.excused, { [-1]: help, 1: help });
  while (s.step < 90) playButtons(s);
  const swings = playButtons(s, 'R', 'L');
  assert.deepEqual(
    swings.filter((e) => e.type === 'kick').map((e) => e.grade),
    ['good', 'good'],
  );
  assert.equal(s.tally.whiffs, 0);
  while (s.time < help) playButtons(s);
  assert.equal(
    playButtons(s, 'R').find((e) => e.type === 'kick')?.grade,
    'whiff',
  );
  assert.equal(s.tally.whiffs, 1);
  assert.ok(s.time < s.pony.invuln);
});

void test('a tin hat surviving the Spikes blast still rebounds during mercy', () => {
  const s = createFury({ seed: 5, perks: ['spikes'] });
  const { second } = pair(s, -0.27);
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

void test('an AUTO sweep extends a shorter excuse on its own side without forgiving the whole sweep', () => {
  const s = createFury({ seed: 5 });
  s.phase = 'wave';
  marchingSheep(s, -0.27, 1);
  marchingSheep(s, 6, -1);
  playButtons(s);
  const help = s.pony.invuln;
  assert.equal(s.tally.hurts, 1);
  while (s.step < 120) playButtons(s);
  s.meter.armed = true;
  s.meter.weapon = 'boot';
  const target = marchingSheep(s, s.time + 0.08, 1);
  const shot = playButtons(s, 'R');
  assert.equal(shot.find((e) => e.type === 'kill')?.uid, target.uid);
  assert.equal(s.pony.excused[-1], help);
  while (s.step < 151) playButtons(s);
  assert.ok(s.time > help);
  assert.equal(
    playButtons(s, 'R').find((e) => e.type === 'kick')?.grade,
    'good',
  );
  while (s.step < 190) playButtons(s);
  assert.equal(
    playButtons(s, 'R').find((e) => e.type === 'kick')?.grade,
    'whiff',
  );
  assert.ok(s.time < s.pony.invuln);
  assert.equal(s.tally.whiffs, 1);
});
