import assert from 'node:assert/strict';
import test from 'node:test';
import { defaultFurySave } from '../../src/save/save';
import { optionsFor, planRun } from '../../src/ui/selection';
import { stepContacts } from '../../src/sim/combat/contact';
import { resolveTap } from '../../src/sim/combat/kick';
import { stepMissiles } from '../../src/sim/combat/missiles';
import { marchingSheep, playButtons } from './entrants';
import { startRampage } from '../../src/sim/combat/slay';
import { createFury } from '../../src/sim/sim';
import { placeEnemy } from '../../src/sim/combat/paths';
import { CONTACT, INVULN, STEP, STRIKE } from '../../src/sim/tuning';
import type { FuryState } from '../../src/sim/types/types';

/** Two arrivals close enough to touch or be hit in one step. */
function pair(s: FuryState, at: number) {
  const first = marchingSheep(s, at, 1);
  const second = marchingSheep(s, at, 1);
  s.events.length = 0;
  return { first, second };
}

void test('a heavier attacker landing beside a lighter one takes the same two hearts even if neither hoof answers', () => {
  const save = defaultFurySave();
  for (const [level, seed, tick, light, heavy, actor, riders] of [
    [90, 6, 200, 'R', 'L', 'cork', 6],
    [97, 5, 182, 'L', 'R', 'gasPig', 6],
    [101, 8, 191, 'R', 'L', 'beef', undefined],
  ] as const) {
    const plan = planRun({ freeLevel: level }, save, seed);
    const s = createFury(optionsFor(plan, save));
    for (let i = 1; i < tick; i++) playButtons(s);
    const [first, second] = s.enemies;
    if (!first || !second) assert.fail('missing attackers');
    assert.equal(first.riders, undefined);
    assert.equal(first.side, -second.side);
    assert.equal(second.actor, actor);
    assert.equal(second.hard, true);
    assert.equal(second.riders, riders);
    assert.equal(s.pony.hearts, 3);
    assert.equal(s.tally.hurts, 0);
    for (const [keys, source, hearts] of [
      [[], second, 1],
      [[light], second, 1],
      [[heavy], first, 2],
      [[light, heavy], null, 3],
    ] as const) {
      const run = structuredClone(s);
      const events = playButtons(run, ...keys);
      const wounds = events.filter((ev) => ev.type === 'hurt');
      assert.deepEqual(
        wounds.map((ev) => [ev.uid, ev.actor, ev.side]),
        source ? [[source.uid, source.actor, source.side]] : [],
      );
      assert.equal(run.pony.hearts, hearts);
      assert.equal(run.phase, 'wave');
    }
  }
});

void test('equal damage keeps arrival order and mercy rebounds the second stack without another wound', () => {
  for (const riders of [4, 6]) {
    const s = createFury({ seed: 5 });
    s.stop = 96;
    s.phase = 'wave';
    const { first, second } = pair(s, -0.27);
    first.hard = second.hard = true;
    first.riders = riders;
    second.riders = 6;
    stepContacts(s);
    const winner = riders === 4 ? second : first;
    const other = winner === first ? second : first;
    assert.equal(s.pony.hearts, 1);
    assert.equal(s.tally.hurts, 1);
    assert.deepEqual(
      s.events.flatMap((ev) =>
        ev.type === 'hurt' || ev.type === 'bonk' ? [[ev.type, ev.uid]] : [],
      ),
      [
        ['hurt', winner.uid],
        ['bonk', other.uid],
      ],
    );
  }
});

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

// Two paths to the same arrival. At level 69, tick 797, the previous drive
// and a fresh marcher booked the same step from different starting clocks.
function sameFront(offset: number, pace: number, advance = 0) {
  const s = createFury({ seed: 11 });
  s.stop = 68;
  s.levelStep = offset;
  s.step = offset + 796;
  s.time = s.step * STEP;
  s.since = offset * STEP;
  s.phase = 'wave';
  const first = marchingSheep(s, s.time + STEP + 30 * STEP, 1);
  const second = marchingSheep(s, s.time + 31 * STEP - advance, 1);
  for (const e of [first, second]) {
    e.v = pace;
    placeEnemy(e, s.time);
  }
  return { s, first, second };
}

void test('a Jackhammer pays the third link to the first of two aligned arrivals on either clock but keeps a real lead', () => {
  for (const offset of [0, 336094]) {
    for (const lead of [0, STEP / 1000]) {
      const { s, first, second } = sameFront(offset, 950.4, lead);
      first.kind = 'bomber';
      first.actor = 'tnt';
      second.actor = 'emberPig';
      second.hp = 2;
      first.hard = second.hard = true;
      s.missiles.push({
        uid: ++s.uid,
        kind: 'drive',
        side: 1,
        d: 329.5,
        end: 460,
        pierce: 29,
        chain: 2,
        big: true,
        bounced: true,
        actor: 'sheep',
        cause: 'trick',
      });
      const kill = playButtons(s).find((e) => e.type === 'kill');
      assert.equal(kill?.uid, first.uid);
      assert.equal(kill?.chain, lead ? 4 : 3);
    }
  }
});

void test('Bees settle on the first of two aligned guests and leave a genuinely nearer target first', () => {
  for (const offset of [0, 336094]) {
    for (const lead of [0, STEP / 1000]) {
      const { s, first, second } = sameFront(offset, 600, lead);
      s.mods.bees = true;
      marchingSheep(s, s.time + STEP, -1);
      const kill = playButtons(s, 'L').find(
        (e) => e.type === 'kill' && e.cause === 'perk',
      );
      assert.equal(
        kill?.type === 'kill' ? kill.uid : 0,
        lead ? second.uid : first.uid,
      );
    }
  }
});

void test('the cod crew picks the same victim for two equal approaches on both clocks and follows a true lead', () => {
  for (const offset of [0, 336094]) {
    for (const lead of [0, STEP / 1000]) {
      const { s, first, second } = sameFront(offset, 600, lead);
      s.gadgets = [{ id: 'cod', level: 1, next: s.time }];
      const shot = playButtons(s).find((e) => e.type === 'gadget');
      assert.equal(shot?.target, lead ? second.uid : first.uid);
    }
  }
});

void test('a bellows burst pops shots in cast order at equal depth without skipping an earlier round', () => {
  for (const offset of [0, 336094]) {
    for (const lead of [0, STEP / 1000]) {
      const { s, first, second } = sameFront(offset, 600, lead);
      first.kind = second.kind = 'shot';
      s.wind = {
        1: { from: 110, source: 9, action: 'shove', untilTick: s.step + 1 },
      };
      const pop = playButtons(s).find((e) => e.type === 'stage');
      assert.equal(pop?.action, 'pop');
      assert.equal(pop?.uid, lead ? second.uid : first.uid);
    }
  }
});

void test('a tandem cleave lengthens the same rear drive on a dead heat and respects a real lead', () => {
  for (const offset of [0, 336094]) {
    for (const lead of [0, STEP / 1000]) {
      const { s, first, second } = sameFront(offset, 50, lead);
      s.mods.cleave = true;
      first.kind = second.kind = 'tandem';
      first.link = second.link = 43;
      const yank = playButtons(s, 'R').find((e) => e.type === 'stage');
      assert.equal(yank?.action, 'yank');
      assert.equal(yank?.uid, lead ? first.uid : second.uid);
    }
  }
});

// Level 193 throws a cog at +4338, due on +4466. After a long trip
// its halfway point must still be the same left kick on +4402.
void test('a Cuckoo cog is kickable exactly at half flight on both clocks and never just before', () => {
  for (const offset of [0, 144361]) {
    for (const late of [0, STEP / 1000]) {
      const s = createFury({ seed: 11, perks: ['long'] });
      s.phase = 'wave';
      s.levelStep = offset;
      s.step = offset + 4401;
      s.time = s.step * STEP;
      const round = marchingSheep(s, (offset + 4466) * STEP + late, -1);
      round.kind = 'shot';
      round.actor = 'cog';
      const span = round.at - (offset + 4338) * STEP;
      round.path = { type: 'lob', span, apex: 125, height: 62, skip: true };
      round.v = 91 / span;
      const hit = playButtons(s, 'L').find((e) => e.type === 'hit');
      assert.equal(hit?.uid, late ? undefined : round.uid);
    }
  }
});

void test('a gust shoves the same leader when two different speeds meet, unless the slower one is truly nearer', () => {
  for (const offset of [0, 336094]) {
    for (const lead of [0, STEP / 1000]) {
      const { s, first, second } = sameFront(offset, 600);
      second.at = s.time + 61 * STEP - lead;
      second.v = 300;
      s.wind = {
        1: { from: 110, source: 9, action: 'gust', untilTick: s.step + 1 },
      };
      const gust = playButtons(s).find((e) => e.type === 'stage');
      assert.equal(gust?.action, 'gust');
      assert.equal(gust?.uid, lead ? second.uid : first.uid);
    }
  }
});
