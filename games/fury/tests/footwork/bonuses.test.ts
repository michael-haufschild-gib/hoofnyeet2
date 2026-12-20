import assert from 'node:assert/strict';
import test from 'node:test';
import { furySim } from '../../src/sim/def';
import { FOOTWORK } from '../../src/sim/footwork';
import { commandShow } from '../../src/sim/types/command';
import type { FootCode, FootPad } from '../../src/sim/types/footwork';
import { contactDamage } from '../../src/sim/combat/contact';
import {
  COMMAND_REST_TICKS,
  crowdSpan,
  fanMail,
} from '../../src/sim/types/footwork';
import {
  afterglowTicks,
  bonusCoverTicks,
  GUARD_TICKS,
} from '../../src/sim/combat/special';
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
  assert.deepEqual(s.tally.recent, [
    ...starters,
    'LRXLL.RX',
    'LLRR.LL',
    'LRXLL.RX',
  ]);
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
  assert.equal(s.tally.recent, undefined);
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
  assert.deepEqual(s.tally.recent, ['LLRR.LLR']);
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
  assert.deepEqual(resumed.tally.recent, ['LRRL.RR']);
  assert.equal(resumed.meter.scored, undefined);
});

void test('the late crowd grows from one to forty-four acts and a half-spaced repeat earns one eighth of the extra cover rounded to tenths', () => {
  const s = testStage();
  assert.equal(bonusCoverTicks(s, 'LRXRR.RX'), 0);
  s.stop = 30;
  assert.equal(bonusCoverTicks(s, 'LRXRR.RX'), 120);
  s.tally.recent = ['LRXRR.RX'];
  assert.equal(crowdSpan(39), 0);
  assert.equal(crowdSpan(40), 1);
  assert.equal(crowdSpan(99), 36);
  assert.equal(crowdSpan(112), 44);
  assert.equal(crowdSpan(500), 44);
  s.stop = 112;
  assert.equal(bonusCoverTicks(s, 'LRXRR.RX'), 0);
  assert.equal(bonusCoverTicks(s, 'LLRR.LLR'), 168);
  s.meter.scored = ['LRRL.RR'];
  assert.equal(bonusCoverTicks(s, 'LRRL.RR'), 120);
  assert.equal(bonusCoverTicks(s, 'LLRR.LL'), 240);
  assert.equal(bonusCoverTicks(s, 'LRXLL.RX'), 432);
  s.tally.recent.push(...Array<FootCode>(22).fill('LLRR.RR'));
  assert.equal(bonusCoverTicks(s, 'LRXRR.RX'), 60);
  s.tally.recent.push(...Array<FootCode>(22).fill('LLRR.LL'));
  assert.equal(bonusCoverTicks(s, 'LRXRR.RX'), 432);
});

void test('a late first connection gets the promised guard through its last tick with no free repeat on a returned hit', () => {
  const s = testStage(114);
  const code = 'LRRL.RR';
  const bonus = bonusCoverTicks(s, code);
  assert.equal(bonus, 120);
  assert.deepEqual(show(s, code), [48000]);
  assert.deepEqual(s.tally.recent, [code]);
  assert.equal(afterglowTicks(s), bonus);
  const until = s.meter.guard?.untilTick;
  if (until === undefined) assert.fail('Missing paid guard');
  wait(s, until + bonus - 1);
  assert.equal(afterglowTicks(s), bonus);
  playButtons(s);
  const expired = s.meter.guard;
  assert.equal(expired, undefined);
  wait(s, s.step + COMMAND_REST_TICKS);
  assert.equal(bonusCoverTicks(s, code), 0);
  enter(s, code);
  marchingSheep(s, s.time - 0.3, -1);
  assert.deepEqual(receipts(playButtons(s, 'sDown', 'sUp')), [0]);
  wait(s, s.step + commandShow(code).ticks + GUARD_TICKS - 1);
  assert.equal(s.meter.guard?.untilTick, s.step + 1);
  assert.equal(afterglowTicks(s), 0);
  playButtons(s);
  assert.equal(s.meter.guard, undefined);
  assert.deepEqual(s.tally.recent, [code, code]);
});

void test('a fiftieth act retires only the oldest receipt without rewriting the entry checkpoint', () => {
  const s = testStage(125);
  const entry = FOOTWORK.slice(0, 49).map((move) => move.code);
  s.tally.recent = entry;
  s.checkpoint.tally.recent = entry;
  show(s, 'LRRL.RR');
  assert.deepEqual(s.tally.recent, [...entry.slice(1), 'LRRL.RR']);
  assert.deepEqual(
    s.checkpoint.tally.recent,
    FOOTWORK.slice(0, 49).map((m) => m.code),
  );
});

void test('helmet damage doubles after level one hundred until a fresh POWER earns a fan for three paid moves', () => {
  for (const [level, repeats, hard, remaining, saved] of [
    [100, 1, true, 2, false],
    [101, 0, true, 1, false],
    [101, 1, true, 2, true],
    [101, 3, true, 2, true],
    [101, 4, true, 1, false],
    [101, 1, false, 2, false],
  ] as const) {
    const s = testStage(level);
    s.tally.recent = Array.from({ length: repeats }, () => 'LLRR.LL' as const);
    const tin = marchingSheep(s, 0.25, 1);
    tin.v = 450;
    tin.size = 1.4;
    tin.hard = hard;
    wait(s, 61);
    const hurt = playButtons(s).find((e) => e.type === 'hurt');
    assert.equal(hurt?.hearts, remaining);
    assert.equal(hurt?.uid, tin.uid);
    assert.equal(hurt?.fan === true, saved);
  }
});

void test('an empty finisher leaves the fan seated and each paid repeat uses one of the three places', () => {
  const s = testStage(110);
  const code = 'LRRL.RR';
  enter(s, code);
  playButtons(s, 'S');
  wait(s, s.step + COMMAND_REST_TICKS);
  assert.equal(fanMail(s), 0);
  for (const left of [3, 2, 1, 0]) {
    show(s, code);
    assert.equal(fanMail(s), left);
    wait(s, s.step + COMMAND_REST_TICKS);
    assert.equal(fanMail(s), left);
  }
  show(s, 'LLRR.LL');
  assert.equal(fanMail(s), 3);
});

void test('the current crowd remembers the previous 44 paid moves even at the back of the receipt roll', () => {
  const s = testStage(125);
  const code = 'LLRR.LL';
  const others = FOOTWORK.filter((m) => m.code !== code).map((m) => m.code);
  for (const gap of [43, 44]) {
    s.tally.recent = [code, ...others.slice(0, gap), code, code, code];
    assert.equal(fanMail(s), gap === 44 ? 1 : 0);
  }
  s.stop = 99;
  assert.equal(fanMail(s), 0);
});

void test('the fan catches the extra punch from a boss or shot and leaves the wound and two-hit floors intact', () => {
  const s = testStage(101);
  const e = marchingSheep(s, 3, -1);
  s.tally.recent = ['LLRR.RR'];
  for (const kind of ['shot', 'boss'] as const) {
    e.kind = kind;
    assert.equal(contactDamage(s, e, 0), 2);
    assert.equal(contactDamage(s, e), 1);
  }
  s.pony.hearts = 2;
  assert.equal(fanMail(s), 0);
  assert.equal(contactDamage(s, e), 1);
  s.pony.maxHearts = 2;
  assert.equal(fanMail(s), 0);
  assert.equal(contactDamage(s, e, 0), 1);
});
