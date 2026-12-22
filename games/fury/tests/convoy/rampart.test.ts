import assert from 'node:assert/strict';
import test from 'node:test';
import { wound } from '../../src/sim/combat/blast';
import { kickable } from '../../src/sim/combat/kick';
import { fireSpecial } from '../../src/sim/combat/special';
import { bossAmmo } from '../../src/sim/content/realms';
import { tapFury } from '../../src/sim/sim';
import { STEP } from '../../src/sim/tuning';
import type { FuryState } from '../../src/sim/types/types';
import { marchingSheep } from '../combat/entrants';
import { bossBout } from '../combat/late-cast';
import { stepOnce } from '../support/fury-bot';

function advance(s: FuryState, ticks: number) {
  for (let t = 0; t < ticks; t++) stepOnce(s);
}

void test('tiered walls start on ordinary pairs and skip duels, solo suns and active banks', () => {
  for (const [stop, strength] of [
    [39, 12],
    [74, 14],
    [99, 16],
  ] as const) {
    const { s } = bossBout(stop);
    assert.deepEqual(s.rampart, { stage: 'push', strength });
  }
  for (const stop of [34, 36, 40, 41, 59, 76, 91])
    assert.equal(bossBout(stop).s.rampart, undefined);
  const { s } = bossBout(39);
  delete s.rampart;
  s.enemies.length = 0;
  s.chart.length = 0;
  s.phase = 'lull';
  s.since = s.time - 0.4;
  const pig = marchingSheep(s, s.time + 0.5, 1);
  pig.kind = 'pinata';
  pig.actor = 'piggy';
  pig.flips = 3;
  stepOnce(s);
  assert.equal(s.phase, 'boss');
  assert.equal(s.enemies.includes(pig), true);
  assert.equal(s.rampart, undefined);
});

void test('a perched boss behind a rolling panel deflects machinery but takes a return, a trick and a nuclear blast', () => {
  const { s, host } = bossBout(39);
  advance(s, 320);
  assert.equal(host.path.type, 'hold');
  const hp = host.hp;
  s.meter.sweep.side = host.side;
  for (const cause of ['super', 'gadget', 'blast', 'gas'] as const)
    wound(s, host, 1, cause, 'perfect');
  assert.equal(host.hp, hp);
  for (const cause of [
    'return',
    'trick',
    'special',
    'rampage',
    'kick',
  ] as const)
    wound(s, host, 1, cause, 'perfect');
  assert.equal(host.hp, hp - 5);
  s.meter.sweep.side = 0;
  wound(s, host, 2, 'super', 'perfect');
  assert.equal(host.hp, hp - 7);
});

// Leave a living boss and an offstage entrant to keep the real escort scheduler at rest.
function openLane(at: number) {
  const { s, host } = bossBout(39);
  s.pony.invuln = s.time + 6;
  advance(s, at);
  s.pony.invuln = 0;
  s.enemies = [host];
  host.path = { type: 'hold', d: 250 };
  host.shove = null;
  host.next = s.time + 5;
  const note = s.chart[0];
  if (!note) assert.fail('missing escort');
  note.at = s.time + 10;
  s.chart = [note];
  return s;
}

void test('a learned two-hit command breaks the first rack on its second real impact and keeps the gold draw', () => {
  const s = openLane(140);
  const before = s.tally.lastSpecial;
  fireSpecial(s, s.tally.hits, { code: 'LLRR.LL', side: -1 });
  marchingSheep(s, s.time + 46 * STEP, -1);
  advance(s, 45);
  assert.deepEqual(s.rampart, { stage: 'push', strength: 12 });
  stepOnce(s);
  assert.deepEqual(s.rampart, { stage: 'push', strength: 3 });
  advance(s, 120);
  marchingSheep(s, s.time + STEP, -1);
  const events = stepOnce(s);
  assert.deepEqual(
    events.filter((e) => e.type === 'rampart'),
    [{ type: 'rampart', stage: 'break' }],
  );
  assert.deepEqual(s.rampart, { stage: 'open', tick: s.step });
  assert.equal(s.tally.lastSpecial, before);
});

void test('a last-tick heel wins the crack before a simultaneous bite, protects the other lane and then expires', () => {
  const s = openLane(599);
  s.rampart = { stage: 'push', strength: 1 };
  const hearts = s.pony.hearts;
  marchingSheep(s, s.time + 0.12, -1);
  const right = marchingSheep(s, s.time - 0.4, 1);
  tapFury(s, -1);
  const events = stepOnce(s);
  assert.deepEqual(
    events.filter((e) => e.type === 'rampart'),
    [{ type: 'rampart', stage: 'break' }],
  );
  assert.equal(
    events.some((e) => e.type === 'bonk' && e.uid === right.uid),
    true,
  );
  assert.equal(s.pony.hearts, hearts);
  advance(s, 66);
  assert.equal(s.rampart, undefined);
  marchingSheep(s, s.time - 0.4, 1);
  stepOnce(s);
  assert.equal(s.pony.hearts, hearts - 1);
});

function nextPanel(s: FuryState) {
  const owner = s.rampart?.stage === 'load' ? s.rampart.owner : undefined;
  const events = stepOnce(s);
  if (owner === undefined) return undefined;
  const shot = events.find((e) => e.type === 'shot' && e.owner === owner);
  if (shot?.type !== 'shot') return undefined;
  const boss = s.enemies.find((e) => e.uid === owner);
  const load = s.enemies.find((e) => e.uid === shot.uid);
  if (!boss || !load || load.path.type !== 'lob')
    assert.fail('missing payload');
  assert.equal(load.actor, bossAmmo(boss.actor));
  assert.equal(load.hard, true);
  assert.equal(load.side, boss.side);
  assert.equal(load.path.span >= 0.9, true);
  return load;
}

function fireRack(offset: number) {
  const { s } = bossBout(39, 11, offset);
  s.pony.invuln = s.time + 30;
  advance(s, 599);
  const spill = stepOnce(s);
  assert.deepEqual(
    spill.filter((e) => e.type === 'rampart'),
    [{ type: 'rampart', stage: 'spill' }],
  );
  assert.deepEqual(s.rampart, { stage: 'load', shells: 3 });
  const launches = [];
  for (let i = 0; i < 480; i++) {
    const panel = nextPanel(s);
    if (panel) launches.push([i + 601, panel.actor, panel.side]);
  }
  assert.equal(s.rampart, undefined);
  return launches;
}

void test('all three surviving panels use visible owner pitches with the same clocks after Continue', () => {
  const pitches = fireRack(0);
  assert.equal(pitches.length, 3);
  assert.deepEqual(pitches, [
    [714, 'toeTeeth', 1],
    [790, 'toeTeeth', 1],
    [863, 'cornEye', -1],
  ]);
  assert.deepEqual(fireRack(151557), pitches);
});

void test('the first surviving panel can be kicked back to the shooter or cause one actual hit', () => {
  const { s } = bossBout(39);
  s.pony.invuln = s.time + 30;
  advance(s, 845);
  const round = s.enemies.find((e) => e.actor === 'toeTeeth' && e.hard);
  if (!round) assert.fail('missing first panel');
  assert.equal(kickable(s, round, round.side), true);
  s.pony.invuln = 0;
  s.enemies = s.enemies.filter((e) => e === round || e.kind === 'boss');
  const pressed = structuredClone(s);
  tapFury(pressed, round.side);
  const events = stepOnce(pressed);
  const returned = events.find(
    (e) => e.type === 'hit' && e.returned === round.uid,
  );
  assert.equal(returned?.type === 'hit' && returned.uid, round.owner);
  const hearts = s.pony.hearts;
  let contact;
  for (let i = 0; i < 100 && !contact; i++)
    contact = stepOnce(s).find((e) => e.type === 'hurt');
  assert.equal(contact?.uid, round.uid);
  assert.equal(s.pony.hearts, hearts - 1);
});
