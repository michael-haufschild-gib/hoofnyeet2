import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { CHECK_EVERY, stateHash } from '../../../packages/core/src/index';
import { checkGolden, divergence } from '../../../packages/testkit/src/index';
import { furySim } from '../src/sim/def';
import { furyClock } from '../src/sim/clock';
import { createFury } from '../src/sim/sim';
import { FURY_EVENT_TYPES } from './support/fury-events';
import type { FuryState } from '../src/sim/types/types';
import { playFury } from './support/fury-bot';
import { checkFuryGolden, type FuryGolden, replayFury } from './support/golden';

const DIR = new URL('golden/fury/', import.meta.url);
const goldens = new Map(
  readdirSync(DIR)
    .filter((file) => file.endsWith('.json') && file !== 'balance.json')
    .map((file): [string, FuryGolden] => [
      file.slice(0, -'.json'.length),
      JSON.parse(readFileSync(new URL(file, DIR), 'utf8')),
    ]),
);

function golden(name: string) {
  const found = goldens.get(name);
  if (!found) throw new Error('no golden named ' + name);
  return found;
}

void test('every golden log replays to its recorded checks and summary at the current RULES', () => {
  assert.equal(goldens.size, 24);
  for (const [name, log] of goldens)
    assert.deepEqual(checkFuryGolden(log), [], name);
});

void test("every golden holds under @kiln/testkit's checkGolden through Fury's SimDef", () => {
  for (const [name, log] of goldens)
    assert.deepEqual(checkGolden(furySim, log).problems, [], name);
});

void test('the death golden stepped twice side by side never parts, and its sim clock stops once the pony is dead', () => {
  const death = golden('death-stop08');
  assert.equal(divergence(furySim, furySim, death), null);
  const died: FuryState = replayFury(death).state;
  assert.equal(died.phase, 'dead');
  const frozen = furySim.time(died);
  furySim.step(died, ['L', 'R'], []);
  assert.equal(furySim.time(died), frozen);
  assert.equal(frozen, died.step / furySim.hz);
});

void test('together the goldens raise every one of the FuryEvent types at least once', () => {
  const seen = new Set<string>();
  for (const log of goldens.values())
    for (const [, ev] of replayFury(log).events) seen.add(ev.type);
  assert.deepEqual([...seen].sort(), [...FURY_EVENT_TYPES].sort());
});

void test('the mercenary stays locked in level two while the late Boot fires once and the second command asks to switch', () => {
  const performances = (name: string) =>
    replayFury(golden(name)).events.flatMap(([, event]) => {
      if (event.type === 'switchTricks') return ['switch ' + event.code];
      if (event.type !== 'special' || event.stage !== 'fire') return [];
      return [event.footwork?.code ?? event.id];
    });
  assert.deepEqual(performances('special-777'), [
    'dung',
    'quake',
    'copter',
    'trojan',
    'quake',
    'napalm',
    'dung',
  ]);
  assert.deepEqual(performances('boot-stop48'), [
    'LLRR.LLR',
    'switch LLRR.LLR',
    'copter',
    'orbital',
  ]);
});

void test('the level fifteen replay takes out four Trabant panels with both hooves and clears the next fight', () => {
  const { events, state } = replayFury(golden('demolition-stop12'));
  const seams = events.flatMap(([, ev]) =>
    ev.type === 'kick' && ev.demolition && ev.demolition.reaction !== 'dent'
      ? [[ev.side, ev.demolition.damage, ev.demolition.reaction]]
      : [],
  );
  assert.deepEqual(seams, [
    [-1, 36, 'break'],
    [1, 72, 'break'],
    [-1, 108, 'break'],
    [1, 144, 'finish'],
  ]);
  assert.equal(state.stop, 16);
  assert.equal(state.demolition, undefined);
});

void test('sitting out the Trabant adds only its extra live ticks to the run through the following fight', () => {
  const fast = replayFury(golden('demolition-stop12'));
  const slow = replayFury(golden('timeout-stop12'));
  const bell = slow.events.filter(([, e]) => e.type === 'demolition-timeout');
  assert.equal(bell.length, 1);
  assert.equal(slow.state.stop, 16);
  const a = furyClock(fast.state);
  const b = furyClock(slow.state);
  assert.equal(b.levelTicks, a.levelTicks);
  assert.equal(b.runTicks - a.runTicks, 5400 - 1066);
  assert.equal(slow.state.step - fast.state.step, 5400 - 1066);
  assert.deepEqual(slow.state.tally, fast.state.tally);
});

void test('the overtime tour earns both jaw catches and resolves a live wall before reaching level forty-one', () => {
  const { events, state } = replayFury(golden('siege-stop36'));
  const catches = events.flatMap(([, ev]) =>
    ev.type === 'kill' && ev.duel ? [ev.duel.stage] : [],
  );
  assert.deepEqual(catches, ['rail', 'clash']);
  assert.equal(events.filter(([, ev]) => ev.type === 'rampart').length, 1);
  assert.equal(state.stop, 40);
});

void test('the double-thumb replay launches and lands once and stores the cooldown on the next level', () => {
  const { events, state } = replayFury(golden('double-thumb-stop11'));
  const flight = events.flatMap(([at, ev]) =>
    ev.type === 'detonation' ? [[at, ev.stage]] : [],
  );
  assert.deepEqual(flight, [
    [511, 'launch'],
    [621, 'land'],
  ]);
  assert.equal(state.checkpoint.stop, 12);
  assert.equal(state.checkpoint.tally.lastDetonationStop, 11);
  assert.equal(state.meter.detonationTick, undefined);
});

void test('replaying the seed 11 four-level log ends where the perfect bot ends when it plays directly', () => {
  const direct = createFury({ seed: 11 });
  playFury(direct, (s) => s.stop === 4);
  const replayed = replayFury(golden('perfect-11-l4')).state;
  assert.equal(direct.step, 15130);
  assert.equal(replayed.step, direct.step);
  assert.equal(stateHash(replayed), stateHash(direct));
});

void test('dropping one input makes the replay drift at the first check after that input', () => {
  const log = golden('perfect-11-l4');
  const [first] = log.inputs;
  if (!first) throw new Error('perfect-11-l4 has no inputs');
  const run = replayFury({ ...log, inputs: log.inputs.slice(1) });
  const due = Math.ceil(first[0] / CHECK_EVERY) * CHECK_EVERY;
  assert.deepEqual(run.mismatch, { tick: due, kind: 'state' });
  assert.notDeepEqual(checkFuryGolden({ ...log, end: log.end - 1 }), []);
});

void test('a golden with its checks emptied or cut short fails, even when its summary matches its inputs', () => {
  const log = golden('perfect-11-l4');
  const last = log.inputs[log.inputs.length - 1];
  if (!last) throw new Error('perfect-11-l4 has no inputs');
  const shifted: FuryGolden['inputs'][number] = [last[0] + 1, last[1]];
  const moved = { ...log, inputs: [...log.inputs.slice(0, -1), shifted] };
  const forged = { ...moved, summary: replayFury(moved).summary };
  assert.notDeepEqual(checkFuryGolden(forged), []);
  assert.equal(
    checkFuryGolden({ ...forged, checks: [] })[0],
    'checks are not at ticks 0, 120, ..., 15120: first difference at tick 0',
  );
  const cut = checkFuryGolden({ ...log, checks: log.checks.slice(0, -1) });
  assert.equal(
    cut[0],
    'checks are not at ticks 0, 120, ..., 15120: first difference at tick 15120',
  );
});

void test('Again restarts the level the death golden died on, from the checkpoint it left', () => {
  const death = golden('death-stop08');
  const died = replayFury(death).state;
  assert.equal(died.phase, 'dead');
  assert.equal(death.summary.deaths, 1);
  const again = golden('again-stop08');
  assert.deepEqual(again.header.options, {
    seed: died.seed,
    resume: died.checkpoint,
  });
  assert.equal(again.header.options.resume?.stop, 8);
  assert.equal(again.header.options.resume?.tries, 1);
  assert.equal(again.summary.stops, 1);
  assert.equal(again.summary.deaths, 0);
});

void test('every golden except the quitter ends on its target stop without the pony dying', () => {
  for (const [name, log] of goldens) {
    if (log.bot.until === null) continue;
    const end = replayFury(log).state;
    const from = log.header.options.resume?.stop ?? 0;
    assert.equal(end.stop, log.bot.until, name);
    assert.equal(log.summary.stops, end.stop - from, name);
    assert.equal(log.summary.deaths, 0, name);
  }
});

void test('the reroll golden pays 10 then 20 coins for its first two rerolls before it picks', () => {
  const log = golden('reroll-90210');
  const [first] = log.inputs.filter(([, action]) => action === 'X');
  if (!first) throw new Error('reroll-90210 never rerolls');
  const tick = first[0];
  const upTo = log.inputs.filter(([at]) => at <= tick);
  const actions = upTo.filter(([at]) => at === tick).map(([, a]) => a);
  assert.deepEqual(actions.slice(0, 2), ['X', 'X']);
  assert.equal(
    typeof actions[2] === 'object' &&
      'pick' in actions[2] &&
      actions[2].pick > 0,
    true,
  );
  const cut = { ...log, end: tick, checks: [] };
  const paid = replayFury({ ...cut, inputs: upTo }).state.tally.coins;
  const unpaid = upTo.filter(([, action]) => action !== 'X');
  const kept = replayFury({ ...cut, inputs: unpaid }).state.tally.coins;
  assert.equal(kept - paid, 10 + 20);
});
