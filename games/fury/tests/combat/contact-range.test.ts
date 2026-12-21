import assert from 'node:assert/strict';
import test from 'node:test';
import { stepContacts } from '../../src/sim/combat/contact';
import { stepSuper, unleash } from '../../src/sim/combat/supers';
import type { PerkId } from '../../src/sim/types/perk-ids';
import { kickable } from '../../src/sim/combat/kick';
import { placeEnemy, reachesDuringLock } from '../../src/sim/combat/paths';
import { BOSS_ACTS } from '../../src/sim/content/bosses';
import { createFury } from '../../src/sim/sim';
import { CONTACT, STEP, STRIKE } from '../../src/sim/tuning';
import type { Enemy, FuryState } from '../../src/sim/types/types';
import { marchingSheep } from './entrants';
import { stageWave, venueTick } from './venue-run';

function approach(distance: number, speed: number) {
  const s = stageWave(1);
  const e = marchingSheep(s, STEP + (distance - STRIKE) / speed, 1);
  e.v = speed;
  placeEnemy(e, s.time);
  return { s, e };
}

void test('a hoof connects only on the tick the body comes within 124 units even at sprint speed', () => {
  for (const speed of [150, 420, 800, 1100]) {
    const { s, e } = approach(123.875, speed);
    assert.ok(e.d > 124);
    assert.equal(kickable(s, e, 1), false);
    const hit = venueTick(s, 'R').find((event) => event.type === 'hit');
    assert.equal(s.step, 1);
    assert.equal(hit?.uid, e.uid);
    assert.ok(hit && Math.abs(hit.x - 123.875) < 1e-6);
    const far = approach(124.125, speed);
    const miss = venueTick(far.s, 'R');
    assert.equal(miss.find((event) => event.type === 'kick')?.grade, 'whiff');
    assert.equal(far.s.tally.hits, 0);
  }
});

void test('Long Legs and Rampage increase the same physical strike in distinct steps', () => {
  for (const [stretch, rage, edge] of [
    [1, false, 124],
    [1.25, false, 155],
    [1, true, 186],
    [1.25, true, 232.5],
  ] as const) {
    const { s, e } = approach(edge + 0.125, 800);
    s.mods.reach = stretch;
    s.meter.until = rage ? 1 : 0;
    venueTick(s);
    assert.equal(kickable(s, e, 1), false);
    const hit = venueTick(s, 'R').find((event) => event.type === 'hit');
    assert.ok(hit && Math.abs(hit.x - (edge + 0.125 - 800 * STEP)) < 1e-6);
  }
});

void test('a sprint leaves a quarter second at the hoof and still hurts on the next stride', () => {
  const { s, e } = approach(STRIKE, 800);
  e.kind = 'runner';
  e.path = { type: 'dash' };
  for (let tick = 0; tick < 32; tick++) venueTick(s);
  assert.ok(e.d > CONTACT);
  assert.equal(kickable(s, e, 1), true);
  const hurt = venueTick(s).find((event) => event.type === 'hurt');
  assert.equal(hurt?.uid, e.uid);
});

// The gravy pot on level 165 has 32 ticks from the strike line to contact.
// A live tour reaches that line 162291 steps later than a Continue.
function gravyPot(offset: number, late = 0) {
  const s = stageWave(165);
  s.levelStep = offset;
  s.step = offset + 3635;
  s.time = s.step * STEP;
  s.since = offset * STEP;
  const e = marchingSheep(s, (offset + 3604) * STEP + late, 1);
  e.actor = 'gravy';
  e.v = 1645.2;
  return { s, e };
}

void test('an exact arrival hurts on the same tick after travel and Continue unless the last kick lands', () => {
  for (const offset of [0, 162291]) {
    const { s, e } = gravyPot(offset);
    const hurt = venueTick(s).find((event) => event.type === 'hurt');
    assert.equal(hurt?.uid, e.uid, 'offset ' + offset);
    const saved = gravyPot(offset);
    const kick = venueTick(saved.s, 'R').find((event) => event.type === 'hit');
    assert.equal(kick?.uid, saved.e.uid);
    assert.equal(saved.s.tally.hurts, 0);
  }
});

void test('the lock projection includes contact on its last tick and leaves a later arrival alone', () => {
  for (const offset of [0, 162291]) {
    const due = (offset + 3636) * STEP;
    const later = gravyPot(offset, STEP / 1000);
    assert.equal(reachesDuringLock(later.e, due), false);
    venueTick(later.s);
    assert.equal(later.s.tally.hurts, 0);
    venueTick(later.s);
    assert.equal(later.s.tally.hurts, 1);
    assert.equal(
      reachesDuringLock(gravyPot(offset).e, due),
      true,
      'offset ' + offset,
    );
  }
});

function pitchWindow(s: FuryState, e: Enemy) {
  let opens = 0;
  let hot = false;
  for (let tick = 0; tick <= 138; tick++) {
    s.time = tick * STEP;
    placeEnemy(e, s.time);
    const live = kickable(s, e, 1);
    if (live && !hot) opens++;
    if (live) {
      assert.ok(tick >= 54);
      assert.ok(e.d <= 124 * s.mods.reach * (s.meter.until ? 1.5 : 1));
      assert.ok(e.y <= 100 * s.mods.reach * (s.meter.until ? 1.5 : 1));
    }
    hot = live;
  }
  assert.equal(opens, 1);
  assert.equal(hot, true);
}

void test('the complete boss arsenal opens a single continuous counter window after release even under boosts', () => {
  let rounds = 0;
  for (const act of Object.values(BOSS_ACTS)) {
    const second = 'second' in act ? act.second : undefined;
    for (const nozzle of [act.muzzle, second]) {
      if (!nozzle) continue;
      rounds++;
      for (const [stretch, until] of [
        [1, 0],
        [1.25, 0],
        [1, 2],
        [1.25, 2],
      ] as const) {
        const s = stageWave(1);
        s.mods.reach = stretch;
        s.meter.until = until;
        const e = marchingSheep(s, 0.9, 1);
        e.kind = 'shot';
        e.path = { type: 'lob', span: 0.9, ...nozzle };
        e.v = (250 - nozzle.inset - STRIKE) / 0.9;
        pitchWindow(s, e);
      }
    }
  }
  assert.equal(rounds, 45);
});

void test('the thrower round drops into the hoof on tick 98 with its last high frame still out of reach', () => {
  const s = stageWave(1);
  const e = marchingSheep(s, 0.9, -1);
  e.kind = 'shot';
  e.path = { type: 'lob', span: 0.9, apex: 190 };
  e.v = 158 / 0.9;
  for (let tick = 1; tick < 98; tick++) {
    venueTick(s);
    assert.equal(kickable(s, e, -1), false, 'tick ' + tick);
  }
  assert.ok(e.y > 100);
  const hit = venueTick(s, 'L').find((event) => event.type === 'hit');
  assert.equal(hit?.uid, e.uid);
  assert.ok(hit && Math.abs(hit.x + 106.62963) < 1e-5);
  assert.ok(hit && hit.y > 99 && hit.y <= 100);
});

void test('a falling Brünnhilde becomes catchable on her descent with a full thumb window', () => {
  const s = stageWave(1);
  const e = marchingSheep(s, 0.36, -1);
  e.kind = 'pinata';
  e.actor = 'brunnhilde';
  e.path = { type: 'arc', from: -124, to: 92, span: 0.36, at: 0, apex: 276 };
  for (let tick = 1; tick < 39; tick++) {
    venueTick(s);
    assert.equal(kickable(s, e, e.side), false);
  }
  assert.ok(e.y > 100);
  for (let tick = 39; tick <= 69; tick++) {
    venueTick(s);
    assert.equal(kickable(s, e, 1), true);
  }
  const hit = venueTick(s, 'R').find((event) => event.type === 'hit');
  assert.equal(hit?.uid, e.uid);
  assert.ok(hit && hit.x >= CONTACT && hit.x <= STRIKE);
});

void test('a buck earns Perfect within 17 units of the beat and Good immediately beyond either edge', () => {
  for (const [distance, late, grade] of [
    [109.25, 0, 'good'],
    [108.5, 0, 'perfect'],
    [92, 22, 'perfect'],
    [92, 23, 'good'],
  ] as const) {
    const { s } = approach(distance, 200);
    for (let tick = 0; tick < late; tick++) venueTick(s);
    const hit = venueTick(s, 'R').find((event) => event.type === 'hit');
    assert.equal(hit?.grade, grade);
    assert.ok(hit && Math.abs(hit.x - (distance - late * 0.75)) < 1e-6);
  }
});

function impactCourse(level: number, perks: PerkId[] = [], tries = 0) {
  const seed = 1000;
  const start = createFury({ seed, perks });
  const resume = { ...start.checkpoint, stop: level - 1, tries };
  const s = createFury({ seed, resume });
  s.phase = 'wave';
  s.grid.beat = 0.5;
  return s;
}

function oneBite(s: FuryState) {
  marchingSheep(s, s.time - 0.4, -1);
  stepContacts(s);
}

void test('full-health hits from level 31 to overtime take two hearts and spare the extra heart and earned retries', () => {
  for (const [level, gear, tries, remaining] of [
    [30, false, 0, [2, 1, 0]],
    [31, false, 0, [1, 0]],
    [34, true, 0, [2, 1, 0]],
    [34, false, 2, [2, 1, 0]],
    [36, false, 0, [1, 0]],
    [37, false, 0, [1, 0]],
    [37, true, 0, [2, 1, 0]],
    [49, false, 6, [1, 0]],
  ] as const) {
    const s = impactCourse(level, gear ? ['udder'] : [], tries);
    for (const hearts of remaining) {
      oneBite(s);
      assert.equal(s.pony.hearts, hearts, 'level ' + level);
      assert.equal(s.phase, hearts === 0 ? 'dead' : 'wave');
      s.time = s.pony.invuln;
    }
    assert.equal(s.tally.hurts, remaining.length);
  }
});

void test('the Defibrillator brings back two real hits after the first heavy contact and a lethal follow-up', () => {
  const s = impactCourse(34, ['defib']);
  for (const hearts of [1, 2, 1, 0]) {
    oneBite(s);
    assert.equal(s.pony.hearts, hearts);
    s.time = s.pony.invuln;
  }
  assert.equal(s.phase, 'dead');
  assert.equal(s.tally.hurts, 4);
  assert.equal(s.events.filter((e) => e.type === 'revive').length, 1);
});

void test('from level 20 the Flush shares its retreat with the Ghost while preserving revenge and retry cover', () => {
  for (const [level, tries, seconds] of [
    [19, 0, 3.9],
    [20, 0, 1.6],
    [34, 2, 1.975],
    [49, 6, 1.6],
  ] as const) {
    const s = impactCourse(level, ['flush', 'ghostly'], tries);
    oneBite(s);
    assert.equal(s.pony.invuln, seconds);
    s.time += 0.5;
    oneBite(s);
    assert.equal(s.tally.hurts, 1);
    assert.equal(s.tally.kills, 1);
  }
});

void test('a late directional AUTO keeps clearing its lane for 1.3 seconds but the opposite side opens after 0.6', () => {
  for (const [level, weapon, cover] of [
    [30, 'chipper', 1.3],
    [31, 'chipper', 0.6],
    [34, 'nuke', 1.3],
  ] as const) {
    const s = impactCourse(level);
    s.meter.armed = true;
    s.meter.weapon = weapon;
    unleash(s, 1);
    assert.equal(s.meter.sweep.until, 1.3);
    assert.equal(s.pony.invuln, cover);
    s.step = 72;
    s.time = s.step * STEP;
    marchingSheep(s, s.time - 0.4, 1);
    marchingSheep(s, s.time - 0.4, -1);
    stepSuper(s);
    stepContacts(s);
    assert.equal(s.tally.kills, weapon === 'nuke' ? 2 : 1);
    assert.equal(s.tally.hurts, cover === 0.6 ? 1 : 0);
  }
});

void test('pity buys three quarters of a beat of mercy per extra hit and dries up in overtime', () => {
  for (const [level, tries, beats] of [
    [1, 0, 0],
    [1, 1, 0],
    [1, 2, 0.75],
    [1, 4, 1.5],
    [1, 6, 2.25],
    [1, 20, 2.25],
    [37, 3, 0.75],
    [37, 4, 1.5],
    [37, 6, 1.5],
    [39, 4, 1.5],
    [40, 6, 0.75],
    [49, 6, 0],
  ] as const) {
    const start = createFury({ seed: 1000 });
    const resume = { ...start.checkpoint, stop: level - 1, tries };
    const s = createFury({ seed: 1000, resume });
    while (!s.tally.hurts && s.step < 1200) venueTick(s);
    assert.equal(s.tally.hurts, 1);
    const until = s.time + 1.2 + beats * s.grid.beat;
    assert.ok(Math.abs(s.pony.invuln - until) < 1e-8);
    assert.equal(s.pony.excused[-1], s.pony.invuln);
    assert.equal(s.pony.excused[1], s.pony.invuln);
  }
});

void test('a retry charges AUTO faster on the first four hits of a combo while leaving VIPs and banks alone', () => {
  for (const [level, tries, combo, d, kind, meter] of [
    [1, 0, 0, 92, 'grunt', 0.055],
    [1, 1, 0, 92, 'grunt', 0.055],
    [1, 2, 0, 92, 'grunt', 0.06325],
    [1, 4, 0, 92, 'grunt', 0.0715],
    [1, 6, 3, 92, 'grunt', 0.07975],
    [1, 6, 4, 92, 'grunt', 0.055],
    [1, 8, 0, 120, 'grunt', 0.03625],
    [37, 3, 0, 92, 'grunt', 0.06325],
    [37, 4, 0, 92, 'grunt', 0.0715],
    [37, 8, 0, 92, 'grunt', 0.0715],
    [39, 4, 3, 92, 'grunt', 0.0715],
    [39, 4, 4, 92, 'grunt', 0.055],
    [40, 8, 0, 92, 'grunt', 0.06325],
    [49, 8, 0, 92, 'grunt', 0.055],
    [1, 6, 0, 92, 'vip', 0.055],
    [1, 6, 0, 92, 'pinata', 0.055],
  ] as const) {
    const seed = 611;
    const start = createFury({ seed });
    const resume = { ...start.checkpoint, stop: level - 1, tries };
    const s = createFury({ seed, resume });
    s.phase = 'wave';
    s.tally.combo = combo;
    const e = marchingSheep(s, STEP + (d - STRIKE) / 200, 1);
    e.kind = kind;
    if (kind === 'pinata') e.actor = 'piggy';
    venueTick(s, 'R');
    assert.equal(s.tally.hits, 1);
    assert.ok(
      Math.abs(s.meter.meter - meter) < 1e-8,
      'earned ' + s.meter.meter,
    );
  }
});
