import assert from 'node:assert/strict';
import test from 'node:test';
import {
  bankFuryRun,
  bankFuryTime,
  holdsFuryCheckpoint,
} from '../../src/progress';
import { defaultFurySave, parseFurySave } from '../../src/save/save';
import { furyClock, tickFuryClock } from '../../src/sim/clock';
import { stepContacts } from '../../src/sim/combat/contact';
import { blankFury } from '../../src/sim/fresh';
import { hireCrew } from '../../src/sim/gear/crew';
import { perkTray } from '../../src/sim/gear/loot';
import { choosePerk, createFury } from '../../src/sim/sim';
import { powerCount } from '../../src/sim/types/footwork';
import type { FuryState } from '../../src/sim/types/types';
import { optionsFor, planRun } from '../../src/ui/selection';
import { marchingSheep } from '../combat/entrants';
import { stepOnce } from '../support/fury-bot';

const day = '2026-12-20';

void test('Continue keeps the saved seed and POWER book when a different DEV seed launches the page', () => {
  const base = defaultFurySave();
  const run = planRun('stroke', base, day, 11).resume;
  if (!run) assert.fail('Missing Stroke checkpoint');
  const save = { ...base, run };
  const plan = planRun('continue', save, day, 42);
  const resumed = createFury(optionsFor(plan, save, 42));
  assert.equal(resumed.seed, 11);
  assert.equal(powerCount(resumed.seed, resumed.stop), 2);
  assert.deepEqual(resumed.checkpoint, run);
  assert.equal(holdsFuryCheckpoint(run, resumed.checkpoint), true);
  const fresh = planRun('fresh', save, day, 42);
  const first = createFury(optionsFor(fresh, save, 42));
  assert.equal(first.seed, 42);
  assert.equal(first.stop, 0);
  assert.deepEqual(first.perks, []);
  assert.equal(first.tutorial, true);
  assert.equal(furyClock(first).partial, false);
  const daily = planRun('daily', save, day);
  assert.deepEqual(daily, planRun('daily', base, day));
  const today = createFury(optionsFor(daily, save));
  assert.equal(today.stop, 0);
  assert.equal(today.tutorial, 'hints');
  lastHit(today);
  assert.equal(bankFuryRun(save, today, day, true).run, run);
});

void test('Challenge and Stroke start with one legal seeded pick per skipped fight and the regular crew', () => {
  const save = defaultFurySave();
  for (const [mode, stop] of [
    ['challenge', 15],
    ['stroke', 24],
  ] as const) {
    const plan = planRun(mode, save, day, 11);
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
    const tour = blankFury({ seed: 11 });
    for (; tour.stop < stop; tour.stop++) {
      tour.phase = 'pick';
      tour.offer = perkTray(tour, 0);
      const next = s.perks[tour.perks.length];
      if (!next) assert.fail('Missing shop pick');
      choosePerk(tour, tour.offer.indexOf(next));
      assert.equal(tour.phase, 'travel');
      hireCrew(tour.perks, tour.stop + 1);
    }
    assert.deepEqual(s.perks, tour.perks);
    assert.deepEqual(s.tally, {
      ...blankFury({ seed: 11 }).tally,
      ...(stop === 24 ? { orbitalAt: 0 } : {}),
    });
    assert.deepEqual(plan.resume, s.checkpoint);
    assert.deepEqual(
      parseFurySave(JSON.stringify({ run: plan.resume })).run,
      plan.resume,
    );
    assert.deepEqual(planRun(mode, save, day, 11).resume, plan.resume);
    assert.notDeepEqual(planRun(mode, save, day, 12).resume?.perks, s.perks);
  }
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
  const plan = planRun('stroke', save, day, 11);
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
  assert.equal(bankFuryRun(peer, s, null, true, plan.replacing), peer);
  const bank = bankFuryRun(save, s, null, true, plan.replacing);
  assert.equal(bank.run?.stop, 24);
  assert.equal(bank.run?.tries, 1);
  assert.equal(bank.run?.tally.score, 0);
  assert.equal(bank.best, 72);
  assert.equal(bank.bestWorlds, 0);
  assert.equal(bank.tutorialDone, false);
  assert.equal(bankFuryRun(bank, s, null, true, plan.replacing), bank);
  const restored = parseFurySave(JSON.stringify(bank));
  const next = planRun('continue', restored, day);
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
  const second = bankFuryRun(restored, again, null, true, plan.replacing);
  assert.equal(second.run?.tries, 2);
  assert.equal(second.bestWorlds, 0);
  assert.equal(second.runs, 2);
  assert.deepEqual(second.feats, []);
  lastHit(resumed);
  assert.equal(bankFuryRun(second, resumed, null, true), second);
  assert.deepEqual(bankFuryRun(restored, resumed, null, true), second);
});

void test('A new Challenge holds even an identical save until a clear and cannot overwrite another tab after travel', () => {
  const base = defaultFurySave();
  const run = planRun('challenge', base, day, 0).resume;
  if (!run) assert.fail('Missing challenge checkpoint');
  const save = { ...base, run };
  const plan = planRun('challenge', save, day, 0);
  const s = createFury(optionsFor(plan, save));
  assert.equal(s.seed, 0);
  tickFuryClock(s);
  assert.equal(bankFuryTime(save, s, null, plan.replacing), save);
  assert.equal(bankFuryTime(save, s, null).run?.clock?.runTicks, 1);
  s.phase = 'pick';
  s.tally.bosses = 1;
  s.offer = perkTray(s, 0);
  choosePerk(s, 0);
  const won = bankFuryRun(save, s, null, false, plan.replacing);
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
  assert.equal(bankFuryRun(save, advanced, null, true, plan.replacing), save);
  assert.equal(
    bankFuryRun(won, advanced, null, true, plan.replacing).run?.tries,
    1,
  );
});

const borrowed = ['hoarder', 'machinist', 'seconds'];
const shortcuts = [
  ['challenge', 1],
  ['stroke', 0],
] as const;

function borrowedStart([mode, seed]: (typeof shortcuts)[number]) {
  const base = defaultFurySave();
  const plan = planRun(mode, base, day, seed);
  return { base, plan, run: createFury(optionsFor(plan, base)) };
}

void test('Challenge and Stroke deaths bank earned combos but no achievements for borrowed kit through reloads', () => {
  for (const start of shortcuts) {
    const { base, plan, run } = borrowedStart(start);
    run.tally.bestCombo = 50;
    lastHit(run);
    assert.deepEqual(run.news, ['fifty']);
    const saved = bankFuryRun(base, run, null, true, plan.replacing);
    assert.deepEqual(saved.feats, ['fifty']);
    const reloaded = parseFurySave(JSON.stringify(saved));
    const next = planRun('continue', reloaded, day);
    const resumed = createFury(optionsFor(next, reloaded));
    lastHit(resumed);
    const bank = bankFuryRun(reloaded, resumed, null, true);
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
    const bank = bankFuryRun(base, run, null, false, plan.replacing);
    assert.deepEqual(
      bank.feats.filter((id) => borrowed.includes(id)),
      borrowed,
    );
    assert.equal(bank.bestWorlds, run.stop + 1);
  }
});

void test('a single shortcut boss kill earns Paste Maker and keeps earlier medals without claiming the double bill', () => {
  const base = { ...defaultFurySave(), feats: ['hoarder'] };
  const plan = planRun('stroke', base, day, 0);
  const run = createFury(optionsFor(plan, base));
  run.tally.bosses = 1;
  lastHit(run);
  assert.deepEqual(run.news, ['paste']);
  const bank = bankFuryRun(base, run, null, true, plan.replacing);
  assert.deepEqual(bank.feats, ['hoarder', 'paste']);
  assert.equal(bank.bestWorlds, 0);
  assert.equal(bank.run?.tally.bosses, 0);
});
