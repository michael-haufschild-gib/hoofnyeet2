import assert from 'node:assert/strict';
import test from 'node:test';
import { furySim } from '../../src/sim/def';
import { FOOTWORK } from '../../src/sim/footwork';
import { commandShow } from '../../src/sim/types/command';
import { settledTap } from '../rhythm/fingering';
import { leadToFinal, waitForSlot } from '../lessons/player';
import type { FootCode } from '../../src/sim/types/footwork';
import { contactDamage } from '../../src/sim/combat/contact';
import {
  commandRestTicks,
  crowdSpan,
  fanMail,
} from '../../src/sim/types/footwork';
import {
  afterglowTicks,
  bonusCoverTicks,
  GUARD_TICKS,
} from '../../src/sim/combat/special';
import { modsFor } from '../../src/sim/gear/perks';
import { specialCost } from '../../src/sim/types/special';
import type { FuryEvent, FuryState } from '../../src/sim/types/types';
import { coverGuide } from '../../src/ui/moves/cover';
import { chargedWave, marchingSheep, playButtons } from '../combat/entrants';
import { bossBout } from '../combat/late-cast';

function testStage(level = 30) {
  const s = chargedWave();
  s.stop = level - 1;
  s.grid.beat = 1 / 3;
  marchingSheep(s, s.time + 400, 1);
  return s;
}

function receipts(events: FuryEvent[]) {
  return events.filter((e) => e.type === 'footwork').map((e) => e.points);
}

function show(s: FuryState, code: FootCode) {
  leadToFinal(s, code);
  marchingSheep(s, s.time - 0.3, -1);
  const result = settledTap(s);
  waitForSlot(s, s.step + commandShow(code).ticks + GUARD_TICKS);
  return receipts(result);
}

void test('the best six different paid moves score once per level and a harder seventh pays only its improvement', () => {
  const s = testStage(197);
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
    [[48000], [48000], [48000], [48000], [72000], [72000]],
  );
  assert.deepEqual(show(s, 'LRXLL.RX'), [96000]);
  assert.deepEqual(show(s, 'LLRR.LL'), [0]);
  waitForSlot(s, s.step + commandRestTicks(s.stop));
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
  const s = testStage(46);
  leadToFinal(s, 'LRRL.RR');
  playButtons(s, 'S');
  waitForSlot(s, s.step + commandShow('LRRL.RR').ticks + GUARD_TICKS);
  leadToFinal(s, 'LRRL.RR');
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
  leadToFinal(s, 'LLRR.LLR');
  playButtons(s, 'S');
  waitForSlot(s, s.step + commandShow('LLRR.LLR').ticks);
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
  const s = testStage(46);
  leadToFinal(s, 'LRRL.RR');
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
  assert.deepEqual(receipts(events), [46000]);
  const kill = events.find((e) => e.type === 'kill');
  assert.equal(kill?.kind, 'boss');
  assert.equal(s.tally.score, 46000 + (kill?.points ?? 0));
  const score = s.tally.score;
  waitForSlot(s, won + 420);
  playButtons(s, { pick: 0 });
  waitForSlot(s, won + 640);
  assert.equal(s.stop, 46);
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
  assert.equal(crowdSpan(39, s.seed), 0);
  assert.equal(crowdSpan(40, s.seed), 1);
  assert.equal(crowdSpan(99, s.seed), 18);
  assert.equal(crowdSpan(112, s.seed), 22);
  assert.equal(crowdSpan(500, s.seed), 44);
  s.stop = 196;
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

void test('Moves quotes the shorter bonus from boss 101 while waves and boss 100 retain full cover', () => {
  const wave = testStage(101);
  const first = bossBout(100).s;
  for (const s of [wave, bossBout(99).s, first]) {
    s.meter.scored = ['LLRR.RR'];
    const extra = s === first ? 0.5 : 2;
    assert.equal(
      coverGuide(s)?.rows[0]?.label,
      'Fresh · +' + extra + 's cover',
    );
    assert.equal(bonusCoverTicks(s, 'LLRR.LL'), extra * 120);
  }
  const late = bossBout(196).s;
  late.meter.scored = ['LLRR.RR'];
  assert.equal(bonusCoverTicks(late, 'LRXLL.RX'), 108);
  late.tally.recent = ['LRXLL.RX'];
  assert.equal(bonusCoverTicks(late, 'LRXLL.RX'), 0);
});

void test('a paid boss opener keeps its full guard and the next kick before the extra half second expires', () => {
  const { s } = bossBout(100);
  s.meter.scored = ['LLRR.RR'];
  const code = 'LLRR.LL';
  leadToFinal(s, code);
  marchingSheep(s, s.time - 0.3, -1);
  assert.deepEqual(receipts(settledTap(s)), [48000]);
  waitForSlot(s, s.step + commandShow(code).ticks);
  assert.equal(s.meter.guard?.untilTick, s.step + 120);
  assert.equal(afterglowTicks(s), 60);
  const end = s.step + 180;
  playButtons(s, 'R');
  assert.equal(s.pony.aimedAt, s.time);
  waitForSlot(s, end - 1);
  assert.equal(afterglowTicks(s), 60);
  playButtons(s);
  assert.equal(s.meter.guard, undefined);
});

void test('a regular quake in boss 101 keeps its full second of guard with no POWER bonus', () => {
  const { s } = bossBout(100);
  s.tally.hits = specialCost(s.stop);
  s.tally.drawnSpecial = 'quake';
  marchingSheep(s, s.time - 0.3, -1);
  playButtons(s, 'S');
  assert.equal(s.meter.special?.id, 'quake');
  waitForSlot(s, s.step + 84);
  assert.equal(s.meter.guard?.untilTick, s.step + 120);
  assert.equal(afterglowTicks(s), 0);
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
  waitForSlot(s, until + bonus - 1);
  assert.equal(afterglowTicks(s), bonus);
  playButtons(s);
  const expired = s.meter.guard;
  assert.equal(expired, undefined);
  waitForSlot(s, s.step + commandRestTicks(s.stop));
  assert.equal(bonusCoverTicks(s, code), 0);
  leadToFinal(s, code);
  marchingSheep(s, s.time - 0.3, -1);
  assert.deepEqual(receipts(settledTap(s)), [0]);
  waitForSlot(s, s.step + commandShow(code).ticks + GUARD_TICKS - 1);
  assert.equal(s.meter.guard?.untilTick, s.step + 1);
  assert.equal(afterglowTicks(s), 0);
  playButtons(s);
  assert.equal(s.meter.guard, undefined);
  assert.deepEqual(s.tally.recent, [code, code]);
});

void test('a fiftieth act retires only the oldest receipt without rewriting the entry checkpoint', () => {
  const s = testStage(197);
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
    waitForSlot(s, 61);
    const hurt = playButtons(s).find((e) => e.type === 'hurt');
    assert.equal(hurt?.hearts, remaining);
    assert.equal(hurt?.uid, tin.uid);
    assert.equal(hurt?.fan === true, saved);
  }
});

void test('an empty finisher leaves the fan seated and each paid repeat uses one of the three places', () => {
  const s = testStage(110);
  const code = 'LRRL.RR';
  leadToFinal(s, code);
  playButtons(s, 'S');
  waitForSlot(s, s.step + commandRestTicks(s.stop));
  assert.equal(fanMail(s), 0);
  for (const left of [3, 2, 1, 0]) {
    show(s, code);
    assert.equal(fanMail(s), left);
    waitForSlot(s, s.step + commandRestTicks(s.stop));
    assert.equal(fanMail(s), left);
  }
  show(s, 'LLRR.LL');
  assert.equal(fanMail(s), 3);
});

void test('the current crowd remembers the previous 44 paid moves even at the back of the receipt roll', () => {
  const s = testStage(197);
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
