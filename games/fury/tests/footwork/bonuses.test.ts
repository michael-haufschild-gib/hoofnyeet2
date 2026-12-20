import assert from 'node:assert/strict';
import test from 'node:test';
import { furySim } from '../../src/sim/def';
import { FOOTWORK } from '../../src/sim/footwork';
import { commandShow } from '../../src/sim/types/command';
import type { FootCode, FootPad } from '../../src/sim/types/footwork';
import { COMMAND_REST_TICKS } from '../../src/sim/types/footwork';
import { GUARD_TICKS } from '../../src/sim/combat/special';
import { modsFor } from '../../src/sim/gear/perks';
import type { FuryEvent, FuryState } from '../../src/sim/types/types';
import { chargedWave, marchingSheep, playButtons } from '../combat/entrants';

function testStage(level = 30) {
  const s = chargedWave();
  s.stop = level - 1;
  s.grid.beat = 1 / 3;
  marchingSheep(s, s.time + 400, 1);
  return s;
}

function pad(letter: string | undefined): FootPad {
  if (letter === 'L' || letter === 'R' || letter === 'P' || letter === 'S')
    return letter;
  assert.fail('Missing physical key');
}

function wait(s: FuryState, tick: number) {
  while (s.step < tick && s.phase !== 'dead') playButtons(s);
}

function enter(s: FuryState, code: FootCode) {
  const figure = FOOTWORK.find((item) => item.code === code);
  if (!figure) assert.fail('Missing test performance');
  const from = s.step;
  for (const cue of figure.notes) {
    wait(s, from + 20 * cue.slot);
    if (cue.key === 'S') return;
    const held = pad(cue.key[0]);
    const down = held === 'S' ? 'sDown' : held;
    if (cue.key.length === 1) playButtons(s, down);
    else playButtons(s, down, { key: pad(cue.key[1]), held });
    if (cue.key === 'SP') playButtons(s, 'sUp');
  }
}

function receipts(events: FuryEvent[]) {
  return events.filter((e) => e.type === 'footwork').map((e) => e.points);
}

function show(s: FuryState, code: FootCode) {
  enter(s, code);
  marchingSheep(s, s.time - 0.3, -1);
  const result = playButtons(s, 'sDown', 'sUp');
  wait(s, s.step + commandShow(code).ticks + GUARD_TICKS);
  return receipts(result);
}

void test('the best six different paid moves score once per level and a harder seventh pays only its improvement', () => {
  const s = testStage();
  const starters: FootCode[] = [
    'LLRR.LL',
    'LLRR.RR',
    'LRRL.LL',
    'LRRL.RR',
    'LLRR.LLR',
    'LLRR.LRL',
  ];
  assert.deepEqual(
    starters.map((code) => show(s, code)),
    [[30000], [30000], [30000], [30000], [45000], [45000]],
  );
  assert.deepEqual(show(s, 'LRXLL.RX'), [60000]);
  assert.deepEqual(show(s, 'LLRR.LL'), [0]);
  wait(s, s.step + COMMAND_REST_TICKS);
  assert.deepEqual(show(s, 'LRXLL.RX'), [0]);
  assert.equal(s.meter.scored?.length, 6);
  assert.equal(s.meter.scored?.includes('LLRR.LL'), false);
});

void test('an empty act and a blocked repeat do not add a score or use a paid spot', () => {
  const s = testStage();
  enter(s, 'LRRL.RR');
  playButtons(s, 'S');
  wait(s, s.step + commandShow('LRRL.RR').ticks + GUARD_TICKS);
  enter(s, 'LRRL.RR');
  const repeat = playButtons(s, 'S');
  assert.equal(repeat.find((e) => e.type === 'switchTricks')?.code, 'LRRL.RR');
  assert.deepEqual(receipts(repeat), []);
  assert.equal(s.tally.score, 0);
  assert.equal(s.meter.scored, undefined);
});

void test('a real guard save reaches the four-circuit cap while jury and insurance pay only their own rewards', () => {
  const s = testStage(100);
  s.mods = modsFor(['salvage', 'jury']);
  enter(s, 'LLRR.LLR');
  playButtons(s, 'S');
  wait(s, s.step + commandShow('LLRR.LLR').ticks);
  const coins = s.tally.coins;
  assert.ok(coins >= 5);
  assert.equal(s.tally.score, 0);
  marchingSheep(s, s.time - 0.3, -1);
  const first = playButtons(s);
  assert.equal(first.find((e) => e.type === 'bonk')?.guarded, 'saved');
  assert.deepEqual(receipts(first), [72000]);
  marchingSheep(s, s.time - 0.3, -1);
  assert.deepEqual(receipts(playButtons(s)), []);
  assert.equal(s.tally.score, 72000);
  assert.equal(s.tally.coins, coins);
  assert.equal(s.tally.lastSpecial, undefined);
});

void test('a final boss hit pays once before the rank and banks exactly the tally on travel', () => {
  const s = testStage(3);
  enter(s, 'LRRL.RR');
  s.enemies.length = 0;
  s.phase = 'boss';
  const boss = marchingSheep(s, s.time, -1);
  boss.kind = 'boss';
  boss.actor = 'sun';
  boss.count = 1;
  boss.path = { type: 'lunge', d: 250, span: 0.45 };
  boss.next = s.time + 10;
  const events = playButtons(s, 'S');
  const won = s.step;
  assert.equal(s.phase, 'clear');
  assert.deepEqual(receipts(events), [3000]);
  const kill = events.find((e) => e.type === 'kill');
  assert.equal(kill?.kind, 'boss');
  assert.equal(s.tally.score, 3000 + (kill?.points ?? 0));
  const score = s.tally.score;
  wait(s, won + 420);
  playButtons(s, { pick: 0 });
  wait(s, won + 640);
  assert.equal(s.stop, 3);
  assert.equal(s.checkpoint.tally.score, score);
  assert.equal(s.meter.scored, undefined);
  const resumed = furySim.create({ seed: s.seed, resume: s.checkpoint }, []);
  assert.equal(resumed.tally.score, score);
  assert.equal(resumed.meter.scored, undefined);
});
