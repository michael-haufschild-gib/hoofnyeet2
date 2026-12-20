import assert from 'node:assert/strict';
import test from 'node:test';
import { FOOTWORK, type FootPad } from '../../src/sim/footwork';
import { commandShow } from '../../src/sim/types/command';
import { GUARD_TICKS, specialRunning } from '../../src/sim/combat/special';
import { specialCost, type SpecialId } from '../../src/sim/types/special';
import { specialCharge, specialReady } from '../../src/sim/combat/charge';
import { STEP, STRIKE } from '../../src/sim/tuning';
import type { FootCode } from '../../src/sim/types/footwork';
import type { FuryEvent, FuryState, Side } from '../../src/sim/types/types';
import { lessonWave, marchingSheep, playButtons } from '../combat/entrants';

function until(s: FuryState, tick: number) {
  while (s.step < tick && s.phase !== 'dead') playButtons(s);
}

function pads(key: string): FootPad {
  if (key === 'L' || key === 'R' || key === 'P' || key === 'S') return key;
  assert.fail('Missing foot pad');
}

// Leave the last press to the test. Even S-first overlaps must not release a plain special.
function prepare(code: FootCode, reverse = false, id: SpecialId = 'quake') {
  const s = lessonWave(code === 'LLRR.LLR' ? 26 : 197);
  s.tally.drawnSpecial = id;
  s.grid.beat = 1 / 3;
  marchingSheep(s, 10, -1);
  const figure = FOOTWORK.find((f) => f.code === code);
  if (!figure) assert.fail('No opening for ' + code);
  for (const cue of figure.notes) {
    until(s, cue.slot * 20);
    if (cue.key === 'S') break;
    const letters = cue.key.split('');
    if (reverse) letters.reverse();
    const held = pads(letters[0] ?? '');
    playButtons(s, held === 'S' ? 'sDown' : held);
    if (!letters[1]) continue;
    until(s, cue.slot * 20 + 4);
    playButtons(s, { key: pads(letters[1]), held });
    if (cue.key === 'SP') playButtons(s, 'sUp');
  }
  return s;
}

function crowd(s: FuryState) {
  for (let i = 0; i < 8; i++)
    for (const side of [-1, 1] as const) {
      const target = marchingSheep(s, s.time, side);
      target.hard = true;
      target.wait = true;
    }
}

type Hit = Extract<FuryEvent, { type: 'hit' }>;

function play(code: FootCode, side: Side, reverse: boolean) {
  const show = commandShow(code);
  const s = prepare(code, reverse);
  crowd(s);
  let paid = 0;
  const impacts: { tick: number; ev: Hit }[] = [];
  for (let tick = 0; tick < show.ticks; tick++) {
    const events = tick ? playButtons(s) : playButtons(s, 'S');
    for (const e of events) {
      if (e.type === 'footwork') paid++;
      if (e.type === 'hit') impacts.push({ tick, ev: e });
    }
    assert.equal(s.missiles.length, 0, code);
    assert.equal(s.meter.special?.footwork?.code, code);
  }
  const { special } = s.meter;
  assert.equal(specialRunning(special, s.step), true, code);
  assert.equal(specialRunning(special, s.step + 1), false, code);
  playButtons(s);
  assert.equal(s.meter.special, undefined, code);
  assert.equal(s.meter.guard?.untilTick, s.step + GUARD_TICKS, code);
  assert.equal(s.meter.guard?.footwork?.side, side);
  assert.equal(paid, 1, code);
  assert.equal(s.tally.lastSpecial, undefined);
  assert.equal(s.tally.kills, show.limit === 'all' ? 16 : show.limit, code);
  assert.equal(s.enemies.length, 17 - s.tally.kills);
  return impacts;
}

void test('every legal recipe hits on its printed ticks in either overlap order and stays inside its field cap', () => {
  for (const { code, side } of FOOTWORK)
    for (const reverse of [false, true]) {
      const { strikes, limit } = commandShow(code);
      const impacts = play(code, side, reverse);
      assert.equal(
        new Set(impacts.map((x) => x.ev.uid)).size,
        limit === 'all' ? 16 : limit,
        code,
      );
      for (const [strike, pulse] of strikes.entries()) {
        const targets = impacts.filter((x) => x.tick === pulse.tick);
        assert.equal(
          targets.length,
          pulse.count === 'all' ? 16 : pulse.count,
          code,
        );
        for (const [order, { ev }] of targets.entries()) {
          assert.equal(ev.source, 'special');
          assert.deepEqual(ev.footwork, { code, side, strike, order });
          assert.equal(ev.x, ev.side * STRIKE);
          assert.equal(ev.y, 0);
          if (pulse.side)
            assert.equal(ev.side, side === -1 ? pulse.side : -pulse.side, code);
        }
      }
    }
});

void test('the boot lands once on four closest bodies on the opening side, even over an orbital draw', () => {
  const s = prepare('LLRR.LLR', true, 'orbital');
  const span = commandShow('LLRR.LLR').ticks;
  const launch = playButtons(s, 'S');
  const start = s.step;
  assert.deepEqual(
    launch.filter((e) => e.type === 'special'),
    [
      {
        type: 'special',
        id: 'orbital',
        stage: 'fire',
        footwork: { code: 'LLRR.LLR', side: -1 },
      },
    ],
  );
  const near = marchingSheep(s, s.time + 0.5, -1);
  near.wait = true;
  const opposite = marchingSheep(s, s.time + 0.4, 1);
  opposite.wait = true;
  until(s, start + span - 2);
  assert.equal(s.tally.kills, 0);
  assert.equal(s.tally.lastSpecial, undefined);
  const others = [1.3, 0.6, 1.55, 0.9, 0.5].map((delay) =>
    marchingSheep(s, s.time + delay, -1),
  );
  const hits = playButtons(s).filter((e) => e.type === 'hit');
  assert.deepEqual(
    hits.map((e) => e.uid),
    [near.uid, others[4]?.uid, others[1]?.uid, others[3]?.uid],
  );
  assert.equal(s.enemies.includes(opposite), true);
  assert.equal(s.missiles.length, 0);
});

void test('a missed mercenary volley stays spent and a new burst never double taps a surviving tank', () => {
  const s = prepare('LLXRR.RX');
  playButtons(s, 'S');
  const start = s.step;
  until(s, start + 54);
  const tank = marchingSheep(s, s.time, -1);
  tank.hp = 3;
  tank.maxHp = 3;
  tank.wait = true;
  const wave = [];
  while (s.step < start + 191)
    for (const e of playButtons(s))
      if (e.type === 'hit') wave.push([s.step - start, e.uid]);
  assert.deepEqual(wave, [[70, tank.uid]]);
  assert.equal(tank.hp, 1);
  assert.equal(s.tally.kills, 0);
});

void test('a commanded Dung Fu draw gives real taps ordinary grades without a second attack or a false charge', () => {
  const s = prepare('LLRR.LLR', false, 'dung');
  playButtons(s, 'S');
  const first = marchingSheep(s, s.time + 0.15, 1);
  const hit = playButtons(s, 'R');
  assert.equal(hit.find((e) => e.type === 'kick')?.grade, 'good');
  assert.equal(hit.find((e) => e.type === 'hit')?.uid, first.uid);
  assert.equal(s.tally.lastSpecial, undefined);
  assert.equal(s.tally.hits, specialCost(s.stop) + 1);
  assert.equal(s.pony.aim, 1);
});

void test('an empty command uses its entire cover, keeps the draw and never requests a second performance', () => {
  const code = 'LLRR.LLR';
  const s = prepare(code);
  playButtons(s, 'S');
  const last = s.step + commandShow(code).ticks + GUARD_TICKS;
  until(s, last - 1);
  assert.equal(s.meter.guard?.untilTick, last);
  assert.equal(s.tally.lastSpecial, undefined);
  playButtons(s);
  assert.equal(s.meter.refund, undefined);
  assert.equal(specialCharge(s), specialCost(s.stop));
  assert.equal(specialReady(s), true);
  marchingSheep(s, s.time + STEP, -1);
  const next = playButtons(s, 'S');
  assert.deepEqual(
    next.filter((e) => e.type === 'special' && e.stage === 'fire'),
    [{ type: 'special', stage: 'fire', id: 'quake' }],
  );
  assert.equal(next.filter((e) => e.type === 'footwork').length, 0);
});

void test('the last guarded tick can pay once without inventing a damaging command hit', () => {
  const s = prepare('LLRR.LLR');
  playButtons(s, 'S');
  until(s, s.step + commandShow('LLRR.LLR').ticks + GUARD_TICKS - 2);
  marchingSheep(s, s.time - 0.29, 1);
  const saved = playButtons(s);
  assert.deepEqual(
    saved.filter((e) => e.type === 'footwork'),
    [{ type: 'footwork', code: 'LLRR.LLR', side: -1, points: 39000 }],
  );
  assert.equal(saved.find((e) => e.type === 'bonk')?.guarded, 'saved');
  assert.equal(saved.filter((e) => e.type === 'hit').length, 0);
  assert.equal(s.tally.hurts, 0);
  playButtons(s);
  assert.equal(s.meter.guard, undefined);
});

void test('a full-field finale consumes visible opposition while sparing the crowd, prizes, perch and offstage walk-in', () => {
  const s = prepare('LRXLL.RX');
  playButtons(s, 'S');
  until(s, s.step + 250);
  const spectator = marchingSheep(s, s.time, -1);
  spectator.kind = 'vip';
  const bank = marchingSheep(s, s.time, 1);
  bank.kind = 'pinata';
  bank.actor = 'piggy';
  const distant = marchingSheep(s, s.time + 2, 1);
  const waiting = marchingSheep(s, s.time, -1);
  waiting.kind = 'boss';
  waiting.actor = 'sun';
  waiting.path = { type: 'hold', d: 250 };
  waiting.next = s.time + 3;
  const live = marchingSheep(s, s.time + STEP, 1);
  live.kind = 'boss';
  live.actor = 'sun';
  live.path = { type: 'lunge', d: 250, span: 0.45 };
  live.hp = live.maxHp = 4;
  live.count = 1;
  const iron = marchingSheep(s, s.time + 0.45, -1);
  iron.hard = true;
  iron.hp = iron.maxHp = 3;
  const events = playButtons(s);
  assert.deepEqual(
    events
      .filter((e) => e.type === 'hit')
      .map((e) => e.uid)
      .sort((a, b) => a - b),
    [live.uid, iron.uid].sort((a, b) => a - b),
  );
  assert.equal(live.hp, 3);
  assert.equal(waiting.hp, 1);
  assert.equal(s.enemies.includes(iron), false);
  for (const e of [spectator, bank, distant])
    assert.equal(s.enemies.includes(e), true);
});

void test('a two-hit command keeps booking order at equal depth and still takes a real lead', () => {
  for (const lead of [0, STEP / 1000]) {
    const s = prepare('LRRL.RR');
    const nose = marchingSheep(s, s.time - 10 * STEP, -1);
    const left = marchingSheep(s, (s.step - 5) * STEP, -1);
    const right = marchingSheep(s, (s.step - 1) * STEP - 4 * STEP - lead, 1);
    const hits = playButtons(s, 'S').filter((e) => e.type === 'hit');
    assert.deepEqual(
      hits.map((e) => e.uid),
      [nose.uid, lead ? right.uid : left.uid],
    );
  }
});
