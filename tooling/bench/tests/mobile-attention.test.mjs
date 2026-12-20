import test from 'node:test';
import assert from 'node:assert/strict';
import { createMobilePilot } from '../../../games/fury/scripts/players/mobile.mjs';
import { runMobileCareer } from '../../../games/fury/scripts/players/career.mjs';
import {
  mobilePerson,
  mobileStream,
} from '../../../games/fury/scripts/players/people.mjs';
import { MobileAttention } from '../../../games/fury/scripts/players/attention.mjs';
import { FOOTWORK } from '../../../games/fury/src/sim/footwork.ts';
import { furySim } from '../../../games/fury/src/sim/def.ts';
import {
  lessonWave,
  marchingSheep,
} from '../../../games/fury/tests/combat/entrants.ts';

const runner = {
  seed: 42,
  cohort: 'speedrunner',
  participant: 0,
  hz: 60,
  pinch: true,
};

void test('a runner cannot read a resting list or aim even when enemies arrive on the other side', () => {
  const trials = [-1, 1].map((side) => {
    const s = lessonWave(41);
    marchingSheep(s, 2, side);
    Object.defineProperty(s.meter, 'resting', {
      get() {
        throw new Error('Read unseen recoveries');
      },
    });
    const pilot = createMobilePilot(runner);
    pilot.reset(s);
    const actions = [];
    for (let i = 1; i < 115; i++) {
      actions.push(...pilot.sample(s, i));
    }
    assert.equal(pilot.totals().observed, 0);
    assert.equal(pilot.totals().lookups, 0);
    assert.ok(actions.length >= 4);
    return actions;
  });
  assert.deepEqual(trials[0], trials[1]);
});
void test('simulated thumbs keep playing through an unseen special and react after their next glance', () => {
  const person = mobilePerson(runner);
  const sight = new MobileAttention(person, mobileStream('visible'));
  const first = sight.notice(
    { phase: 'wave', stop: 23, busy: false, ready: false },
    2,
    false,
  );
  assert.equal(first.ready, false);
  const sample = (tick, writing) =>
    sight.notice(
      { phase: 'wave', stop: 23, busy: false, ready: true },
      tick,
      writing,
    );
  for (let tick = 4; tick < 180; tick += 2)
    assert.equal(sample(tick, true).ready, false);
  const ticks = [];
  for (let tick = 180; tick <= 800; tick += 2)
    if (sample(tick, false).ready) ticks.push(tick);
  assert.ok(ticks.length > 0);
  assert.ok(ticks[0] >= 180);
  assert.equal(sight.totals.notices, 1);
  assert.equal(sight.totals.waitForGold, ticks[0] - 4);
});
void test('a player remembers their own last show without receiving a hidden cooldown and forgets it after dying', () => {
  const person = mobilePerson(runner);
  const sight = new MobileAttention(person, mobileStream('memory'));
  const frame = (tick) =>
    sight.notice(
      { phase: 'wave', stop: 23, busy: false, ready: false },
      tick,
      false,
    );
  const code = FOOTWORK[1].code;
  sight.remember(code, 10, 23);
  assert.deepEqual(frame(100).resting, [code]);
  assert.deepEqual(frame(2000).resting, []);
  sight.remember(code, 2002, 199);
  assert.deepEqual(frame(4000).resting, [code]);
  sight.reset();
  assert.deepEqual(frame(4004).resting, []);
});
void test('a smash player only changes demolition sides after noticing the new panel', () => {
  const person = mobilePerson(runner);
  const sight = new MobileAttention(person, mobileStream('panel'));
  const panel = (tick, side) =>
    sight.notice({ phase: 'demolition', stop: 29, side }, tick, false).side;
  assert.equal(panel(100, 1), 0);
  assert.equal(panel(250, 1), 1);
  assert.equal(panel(252, -1), 1);
  assert.equal(panel(398, -1), -1);
  assert.equal(panel(400, 0), 0);
  assert.equal(panel(402, -1), 0);
  assert.equal(panel(490, -1), -1);
});
void test('a long bus ride rests thumbs without aging a remembered show or SWITCH before the next fight', () => {
  const sight = new MobileAttention(mobilePerson(runner), () => 0.5);
  const view = (phase, tick) =>
    sight.notice({ phase, tick, side: 0, ready: false }, tick, false);
  const [show, warning] = FOOTWORK.slice(0, 2).map((m) => m.code);
  sight.remember(show, 100, 29);
  sight.warn(warning, 120);
  view('lull', 200);
  assert.deepEqual(view('boss', 300).resting, [show, warning]);
  view('clear', 400);
  view('pick', 900);
  view('travel', 2000);
  view('demolition', 2600);
  sight.reset(false);
  view('intro', 6500);
  assert.deepEqual(view('wave', 6600).resting, [show, warning]);
  assert.deepEqual(view('wave', 7260).resting, [show]);
  assert.deepEqual(view('wave', 8080).resting, []);
});
void test('the blind career leaves paid specials and learning visible in the report and reproduces exactly at 60 Hz', () => {
  const opts = { ...runner, levels: 5, tries: 4 };
  const a = runMobileCareer(opts);
  const b = runMobileCareer(opts);
  assert.equal(a.person.sight, 'feel');
  assert.equal(a.through, 5);
  assert.equal(a.totals.timed, 0);
  assert.equal(a.totals.observed, 0);
  assert.ok(a.totals.waitForGold > 0);
  assert.ok(a.totals.gold > 0);
  assert.deepEqual(a, b);
  assert.equal(a.rules, furySim.rules);
});
void test('an exact ring player is an explicit separate comparison with the same physical hands', () => {
  const opts = { ...runner, levels: 2, tries: 4 };
  const blind = runMobileCareer(opts);
  const machine = runMobileCareer({ ...opts, sight: 'rings' });
  assert.equal(blind.person.rate, machine.person.rate);
  assert.equal(blind.person.sameMs, machine.person.sameMs);
  assert.equal(blind.totals.timed, 0);
  assert.ok(machine.totals.timed > 10);
  assert.throws(() => mobilePerson({ ...runner, sight: 'hidden' }), /sight/);
});

void test('a runner with a 200 ms reach keeps kicking after both starter moves draw a SWITCH', () => {
  const pilot = createMobilePilot({
    ...runner,
    seed: 11,
    slip: 0,
    knows: 2,
    moveMs: 200,
  });
  const s = lessonWave(41);
  marchingSheep(s, 20, 1);
  s.meter.resting = FOOTWORK.slice(0, 2).map((x) => ({
    code: x.code,
    ticks: 1600,
  }));
  pilot.reset(s);
  let swings = 0;
  for (let i = 1; i <= 560; i++) {
    const events = [];
    furySim.step(s, pilot.sample(s, i), events);
    pilot.observe(events);
    swings += events.filter((e) => e.type === 'kick').length;
  }
  assert.equal(pilot.totals().switches, 2);
  assert.ok(swings > 9);
});
