import assert from 'node:assert/strict';
import test from 'node:test';
import {
  bankFuryRun,
  bankFuryTime,
  holdsFuryCheckpoint,
} from '../../src/progress';
import { defaultFurySave, parseFurySave } from '../../src/save/save';
import { furyClock, tickFuryClock } from '../../src/sim/clock';
import { specialCharge } from '../../src/sim/combat/charge';
import { stepContacts } from '../../src/sim/combat/contact';
import { blankFury } from '../../src/sim/fresh';
import { hireCrew } from '../../src/sim/gear/crew';
import { perkTray } from '../../src/sim/gear/loot';
import { choosePerk, createFury } from '../../src/sim/sim';
import { powerCount } from '../../src/sim/types/footwork';
import { GADGETS, perkLevel } from '../../src/sim/types/perk-ids';
import { specialCost } from '../../src/sim/types/special';
import type { FuryState } from '../../src/sim/types/types';
import { optionsFor, planRun } from '../../src/ui/selection';
import { marchingSheep } from '../combat/entrants';
import { playFury, stepOnce } from '../support/fury-bot';

void test('Continue keeps the saved seed and POWER book when a different DEV seed launches the page', () => {
  const base = defaultFurySave();
  const run = planRun('stroke', base, 11).resume;
  if (!run) assert.fail('Missing Stroke checkpoint');
  const save = { ...base, run, feats: ['paste'] };
  const plan = planRun('continue', save, 42);
  const resumed = createFury(optionsFor(plan, save, 42));
  assert.equal(resumed.seed, 11);
  assert.deepEqual(resumed.feats, ['paste']);
  assert.equal(powerCount(resumed.seed, resumed.stop), 2);
  assert.deepEqual(resumed.checkpoint, run);
  assert.equal(holdsFuryCheckpoint(run, resumed.checkpoint), true);
  const fresh = planRun('fresh', save, 42);
  const first = createFury(optionsFor(fresh, save, 42));
  assert.equal(first.seed, 42);
  assert.equal(first.stop, 0);
  assert.deepEqual(first.perks, []);
  assert.equal(first.tutorial, true);
  assert.equal(furyClock(first).partial, false);
  const free = planRun({ freeLevel: 25 }, save, 42);
  assert.deepEqual(free, planRun({ freeLevel: 25 }, base, 42));
  const practice = createFury(optionsFor(free, save, 11));
  assert.equal(practice.seed, 42);
  assert.equal(practice.stop, 24);
  assert.equal(practice.tutorial, false);
  assert.deepEqual(practice.feats, []);
  assert.notDeepEqual(practice.perks, resumed.perks);
  assert.equal(save.run, run);
});

function checkShops(s: FuryState) {
  const tour = blankFury({ seed: s.seed });
  for (; tour.stop < s.stop; tour.stop++) {
    tour.phase = 'pick';
    tour.offer = perkTray(tour, 0);
    if (tour.offer.length) {
      const next = s.perks[tour.perks.length];
      if (!next) assert.fail('Missing shop pick');
      choosePerk(tour, tour.offer.indexOf(next));
      assert.equal(
        tour.phase,
        'travel',
        'Illegal pick at level ' + (tour.stop + 1),
      );
    }
    hireCrew(tour.perks, tour.stop + 1);
  }
  assert.deepEqual(s.perks, tour.perks);
}

void test('Challenge and Stroke start with one legal seeded pick per skipped fight and the regular crew', () => {
  const save = defaultFurySave();
  for (const [mode, stop] of [
    ['challenge', 15],
    ['stroke', 24],
  ] as const) {
    const plan = planRun(mode, save, 11);
    const s = createFury(optionsFor(plan, save));
    assert.equal(s.stop, stop);
    assert.equal(s.seed, 11);
    assert.equal(s.phase, 'intro');
    assert.equal(s.tutorial, false);
    assert.equal(s.checkpoint.pending, undefined);
    assert.equal(s.checkpoint.tries, 0);
    assert.deepEqual(s.tape, []);
    assert.deepEqual(furyClock(s), {
      runTicks: 0,
      levelTicks: 0,
      partial: true,
    });
    assert.equal(powerCount(s.seed, s.stop), stop === 15 ? 0 : 2);
    checkShops(s);
    assert.deepEqual(s.tally, {
      ...blankFury({ seed: 11 }).tally,
      ...(stop === 24 ? { orbitalAt: 0 } : {}),
    });
    assert.deepEqual(plan.resume, s.checkpoint);
    assert.deepEqual(
      parseFurySave(JSON.stringify({ run: plan.resume })).run,
      plan.resume,
    );
    assert.deepEqual(planRun(mode, save, 11).resume, plan.resume);
    assert.notDeepEqual(planRun(mode, save, 12).resume?.perks, s.perks);
  }
});

function practiceAt(level: number) {
  const save = defaultFurySave();
  const plan = planRun({ freeLevel: level }, save, 11);
  return createFury(optionsFor(plan, save));
}

void test('Free Play starts at levels 1 through 200 only and uses their exact POWER book and SPECIAL price', () => {
  for (const level of [0, -1, 1.5, 201, NaN, Infinity])
    assert.throws(() => practiceAt(level), /Invalid Free Play level/);
  const levels = [1, 9, 10, 19, 20, 30, 40, 50, 99, 100, 199, 200];
  const visits = levels.map(practiceAt);
  assert.deepEqual(
    visits.map((s) => s.stop + 1),
    levels,
  );
  assert.deepEqual(
    visits.map((s) => specialCost(s.stop)),
    [5, 5, 10, 10, 15, 20, 25, 30, 30, 40, 40, 50],
  );
  for (const s of visits) {
    assert.equal(specialCharge(s), 0);
    assert.equal(s.tally.score, 0);
    assert.equal(s.tally.bosses, 0);
    assert.deepEqual(furyClock(s), {
      runTicks: 0,
      levelTicks: 0,
      partial: false,
    });
  }
  const lessons = [19, 20, 23, 24, 196, 197, 200].map(practiceAt);
  assert.deepEqual(
    lessons.map((s) => powerCount(s.seed, s.stop)),
    [0, 1, 1, 2, 49, 50, 50],
  );
});

void test('Free Play grants each automatic hire on arrival and only legal shop upgrades through level 200', () => {
  for (const [level, id] of [
    [10, 'fridge'],
    [16, 'sheepish'],
    [22, 'frog'],
    [28, 'coil'],
    [34, 'cod'],
  ] as const) {
    const s = practiceAt(level);
    checkShops(s);
    assert.ok(s.perks.includes(id), id);
    assert.equal(
      s.gadgets.find((g) => g.id === id)?.level,
      perkLevel(s.perks, id),
    );
  }
  const full = practiceAt(200);
  checkShops(full);
  assert.deepEqual(
    full.gadgets.map(({ id, level }) => [id, level]),
    GADGETS.map((id) => [id, 3]),
  );
  assert.deepEqual(perkTray(full, 0), []);
  assert.equal(full.meter.meter, 0.5);
  assert.equal(full.meter.armed, false);
  assert.equal(full.meter.rage, 0);
  assert.equal(full.pony.helmet, false);
  assert.equal(full.pony.defib, false);
});

void test('Free Play earns the first demolition by clearing 15 but selecting 16 begins at the fight', () => {
  const won = practiceAt(15);
  playFury(won, (state) => state.phase === 'demolition', 60);
  assert.equal(won.demolition?.target, 'trabant');
  assert.equal(won.stop, 15);
  const crossed = furyClock(won);
  assert.ok(crossed.runTicks > 0);
  assert.equal(crossed.levelTicks, 0);
  assert.equal(crossed.partial, false);
  const skipped = practiceAt(16);
  assert.equal(skipped.phase, 'intro');
  assert.equal(skipped.demolition, undefined);
  assert.equal(skipped.checkpoint.pending, undefined);
  assert.deepEqual(furyClock(skipped), {
    runTicks: 0,
    levelTicks: 0,
    partial: false,
  });
});

function lastHit(s: FuryState) {
  s.phase = 'wave';
  s.pony.hearts = 1;
  s.pony.helmet = false;
  s.pony.defib = false;
  tickFuryClock(s);
  marchingSheep(s, s.time, 1).d = 0;
  stepContacts(s);
  assert.equal(s.phase, 'dead');
}

void test('Stroke replaces only the chosen tour on first death and banks no skipped wins through Again or Continue', () => {
  const save = {
    ...defaultFurySave(),
    run: blankFury({ seed: 11 }).checkpoint,
  };
  const plan = planRun('stroke', save, 11);
  const s = createFury(optionsFor(plan, save));
  assert.equal(
    holdsFuryCheckpoint(save.run, s.checkpoint, plan.replacing),
    true,
  );
  const peer = { ...save, run: { ...save.run, rage: 0.4 } };
  assert.equal(
    holdsFuryCheckpoint(peer.run, s.checkpoint, plan.replacing),
    false,
  );
  s.tally.score = 72;
  lastHit(s);
  assert.equal(bankFuryRun(peer, s, true, plan.replacing), peer);
  const bank = bankFuryRun(save, s, true, plan.replacing);
  assert.equal(bank.run?.stop, 24);
  assert.equal(bank.run?.tries, 1);
  assert.equal(bank.run?.tally.score, 0);
  assert.equal(bank.best, 72);
  assert.equal(bank.bestWorlds, 0);
  assert.equal(bank.tutorialDone, false);
  assert.equal(bankFuryRun(bank, s, true, plan.replacing), bank);
  const restored = parseFurySave(JSON.stringify(bank));
  const next = planRun('continue', restored);
  const resumed = createFury(optionsFor(next, restored));
  const again = createFury({
    ...optionsFor(plan, bank),
    resume: s.checkpoint,
    retry: 'death',
  });
  assert.deepEqual(again.checkpoint, resumed.checkpoint);
  assert.deepEqual(again.perks, plan.resume?.perks);
  assert.equal(again.goTick, resumed.goTick);
  assert.equal(
    holdsFuryCheckpoint(restored.run, again.checkpoint, plan.replacing),
    true,
  );
  lastHit(again);
  const second = bankFuryRun(restored, again, true, plan.replacing);
  assert.equal(second.run?.tries, 2);
  assert.equal(second.bestWorlds, 0);
  assert.equal(second.runs, 2);
  assert.deepEqual(second.feats, []);
  lastHit(resumed);
  assert.equal(bankFuryRun(second, resumed, true), second);
  assert.deepEqual(bankFuryRun(restored, resumed, true), second);
});

void test('A new Challenge holds even an identical save until a clear and cannot overwrite another tab after travel', () => {
  const base = defaultFurySave();
  const run = planRun('challenge', base, 0).resume;
  if (!run) assert.fail('Missing challenge checkpoint');
  const save = { ...base, run };
  const plan = planRun('challenge', save, 0);
  const s = createFury(optionsFor(plan, save));
  assert.equal(s.seed, 0);
  tickFuryClock(s);
  assert.equal(bankFuryTime(save, s, plan.replacing), save);
  assert.equal(bankFuryTime(save, s).run?.clock?.runTicks, 1);
  s.phase = 'pick';
  s.tally.bosses = 1;
  s.offer = perkTray(s, 0);
  choosePerk(s, 0);
  const won = bankFuryRun(save, s, false, plan.replacing);
  assert.equal(won.bestWorlds, 16);
  assert.equal(won.run?.stop, 16);
  assert.equal(won.run?.clock?.partial, true);
  assert.equal(won.run?.pending, undefined);
  const advanced = createFury({ seed: 0, resume: won.run });
  assert.equal(
    holdsFuryCheckpoint(won.run, advanced.checkpoint, plan.replacing),
    true,
  );
  assert.equal(
    holdsFuryCheckpoint(save.run, advanced.checkpoint, plan.replacing),
    false,
  );
  lastHit(advanced);
  assert.equal(bankFuryRun(save, advanced, true, plan.replacing), save);
  assert.equal(bankFuryRun(won, advanced, true, plan.replacing).run?.tries, 1);
});

const borrowed = ['hoarder', 'machinist', 'seconds'];
const shortcuts = [
  ['challenge', 1],
  ['stroke', 0],
] as const;

function borrowedStart([mode, seed]: (typeof shortcuts)[number]) {
  const base = defaultFurySave();
  const plan = planRun(mode, base, seed);
  return { base, plan, run: createFury(optionsFor(plan, base)) };
}

void test('Challenge and Stroke deaths bank earned combos but no achievements for borrowed kit through reloads', () => {
  for (const start of shortcuts) {
    const { base, plan, run } = borrowedStart(start);
    run.tally.bestCombo = 50;
    lastHit(run);
    assert.deepEqual(run.news, ['fifty']);
    const saved = bankFuryRun(base, run, true, plan.replacing);
    assert.deepEqual(saved.feats, ['fifty']);
    const reloaded = parseFurySave(JSON.stringify(saved));
    const next = planRun('continue', reloaded);
    const resumed = createFury(optionsFor(next, reloaded));
    lastHit(resumed);
    const bank = bankFuryRun(reloaded, resumed, true);
    assert.deepEqual(bank.feats, ['fifty']);
    assert.equal(bank.bestWorlds, 0);
  }
});

void test('a shortcut first clear counts held perks and world milestones on both the card and the save', () => {
  for (const start of shortcuts) {
    const { base, plan, run } = borrowedStart(start);
    run.phase = 'boss';
    run.tally.bosses = 2;
    stepOnce(run);
    assert.equal(run.phase, 'clear');
    assert.deepEqual(
      run.news.filter((id) => borrowed.includes(id)),
      borrowed,
    );
    const bank = bankFuryRun(base, run, false, plan.replacing);
    assert.deepEqual(
      bank.feats.filter((id) => borrowed.includes(id)),
      borrowed,
    );
    assert.equal(bank.bestWorlds, run.stop + 1);
  }
});

void test('a single shortcut boss kill earns Paste Maker and keeps earlier medals without claiming the double bill', () => {
  const base = { ...defaultFurySave(), feats: ['hoarder'] };
  const plan = planRun('stroke', base, 0);
  const run = createFury(optionsFor(plan, base));
  run.tally.bosses = 1;
  lastHit(run);
  assert.deepEqual(run.news, ['paste']);
  const bank = bankFuryRun(base, run, true, plan.replacing);
  assert.deepEqual(bank.feats, ['hoarder', 'paste']);
  assert.equal(bank.bestWorlds, 0);
  assert.equal(bank.run?.tally.bosses, 0);
});
