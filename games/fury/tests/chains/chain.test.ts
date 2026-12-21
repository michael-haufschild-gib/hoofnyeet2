import assert from 'node:assert/strict';
import test from 'node:test';
import { specialCharge, nextSpecial } from '../../src/sim/combat/charge';
import { GUARD_TICKS, specialEndTick } from '../../src/sim/combat/special';
import type { FuryAction } from '../../src/sim/def';
import { CHORD_TICKS, FOOTWORK, type FootPress } from '../../src/sim/footwork';
import { checkpointOf } from '../../src/sim/fresh';
import { furySim } from '../../src/sim/def';
import { commandShow } from '../../src/sim/types/command';
import { commandRestTicks, type FootCode } from '../../src/sim/types/footwork';
import { specialCost } from '../../src/sim/types/special';
import type { FuryEvent, FuryState } from '../../src/sim/types/types';
import {
  commandArena,
  marchingSheep,
  playButtons,
  specialFires,
} from '../combat/entrants';
import { fingerings, firstFingering, settledTap } from '../rhythm/fingering';
import { leadToFinal, waitForSlot } from '../lessons/player';

function launch(s: FuryState, code: FootCode) {
  leadToFinal(s, code);
  const events = settledTap(s);
  assert.equal(specialFires(events)[0]?.footwork?.code, code);
  assert.equal(s.meter.special?.startTick, s.step);
  return s.step;
}

function action(edge: FootPress): FuryAction {
  if (edge.held) return { key: edge.key, held: edge.held };
  return edge.key === 'S' ? 'sDown' : edge.key;
}

function link(s: FuryState, row: FootPress[]) {
  const first = s.step + 1;
  for (const edge of row) {
    waitForSlot(s, first + edge.tick - 1);
    playButtons(s, action(edge));
  }
  const tick = s.step + CHORD_TICKS;
  waitForSlot(s, tick - 1);
  return specialFires(playButtons(s, 'sUp'));
}

void test('all 298 thumb orders can start one step into the previous POWER and launch on their own confirmation tick', () => {
  let orders = 0;
  for (const piece of FOOTWORK) {
    const previous = piece.side === -1 ? 'LLRR.RR' : 'LLRR.LL';
    for (const row of fingerings(piece)) {
      const s = commandArena();
      const start = launch(s, previous);
      const fires = link(s, row);
      assert.deepEqual(
        fires.map((e) => e.footwork?.code),
        [piece.code],
        piece.code,
      );
      assert.equal(
        s.meter.special?.startTick,
        start + 1 + (row.at(-1)?.tick ?? 0) + CHORD_TICKS,
      );
      assert.deepEqual(
        s.meter.resting?.map((e) => e.code),
        [previous, piece.code],
      );
      assert.equal(s.tally.lastSpecial, undefined);
      orders++;
    }
  }
  assert.equal(orders, 298);
});

void test('each of the 2450 different POWER pairs launches before the first show ends and keeps the paid SPECIAL intact', () => {
  // One box every 100 ms, including the four-tick spread inside a two-thumb chord.
  const rows = FOOTWORK.map(({ code }) => ({
    code,
    row: firstFingering(code, 12),
  }));
  let pairs = 0;
  for (const first of FOOTWORK) {
    const active = commandArena();
    const opened = launch(active, first.code);
    const end = opened + commandShow(first.code).ticks;
    for (const { code, row } of rows) {
      if (first.code === code) continue;
      const s = structuredClone(active);
      const name = first.code + ' into ' + code;
      const fires = link(s, row);
      assert.deepEqual(
        fires.map((event) => event.footwork?.code),
        [code],
        name,
      );
      const due = opened + 1 + (row.at(-1)?.tick ?? 0) + CHORD_TICKS;
      assert.equal(s.meter.special?.startTick, due, name);
      assert.ok(s.step < end, name);
      assert.equal(specialCharge(s), specialCost(s.stop), name);
      assert.equal(s.tally.lastSpecial, undefined, name);
      pairs++;
    }
  }
  assert.equal(pairs, 2450);
});

void test('a new opener between the last SPECIAL down and its confirmation still counts for the next page', () => {
  for (let delay = 0; delay <= CHORD_TICKS; delay++) {
    const s = commandArena();
    leadToFinal(s, 'LLRR.LL');
    if (delay === 0) playButtons(s, 'sDown', 'R');
    else {
      playButtons(s, 'sDown');
      waitForSlot(s, s.step + delay - 1);
      playButtons(s, 'R');
    }
    const opening = s.step;
    waitForSlot(s, opening + 17);
    assert.equal(s.meter.special?.footwork?.code, 'LLRR.LL');
    playButtons(s, 'R');
    waitForSlot(s, opening + 34);
    playButtons(s, 'P');
    waitForSlot(s, opening + 48);
    const fire = specialFires(settledTap(s));
    assert.equal(fire[0]?.footwork?.code, 'LLRR.RR', String(delay));
    assert.equal(s.tally.lastSpecial, undefined);
  }
});

function kickDuring(s: FuryState, side: 1 | -1) {
  const live = marchingSheep(s, s.time, side);
  const ev = playButtons(s, side === 1 ? 'R' : 'L');
  assert.equal(s.pony.aim, side);
  assert.equal(ev.find((e) => e.type === 'kick')?.side, side);
  assert.equal(
    ev.filter((e) => e.type === 'hit').find((e) => !e.source)?.uid,
    live.uid,
  );
}

void test('a player can turn to kick either side in the windup and still catch a real opponent under the boot', () => {
  const s = commandArena();
  const from = launch(s, 'LLRR.LLR');
  kickDuring(s, 1);
  waitForSlot(s, from + 17);
  kickDuring(s, -1);
  const next = launch(s, 'LLRR.RR');
  assert.ok(next < from + 179);
  waitForSlot(s, from + 178);
  const target = marchingSheep(s, s.time + 0.62, -1);
  const strike = playButtons(s)
    .filter((e) => e.type === 'hit')
    .find((e) => e.footwork?.code === 'LLRR.LLR');
  assert.equal(strike?.uid, target.uid);
  assert.equal(s.tally.lastSpecial, undefined);
  assert.deepEqual(s.tally.recent, ['LLRR.LLR']);
  assert.equal(s.meter.special?.footwork?.code, 'LLRR.RR');
});

function receipts(events: FuryEvent[]) {
  return events.flatMap((e) => (e.type === 'footwork' ? [e.code] : []));
}

void test('three live POWER moves with one hit count finish on their own targets, each with exactly one receipt', () => {
  const s = commandArena();
  const forecast = nextSpecial(s);
  const start = launch(s, 'LLRR.LLR');
  const left = launch(s, 'LLRR.LL');
  const right = launch(s, 'LLRR.RR');
  assert.ok(right < start + 179);
  const paid: FootCode[] = [];
  const blows: FootCode[] = [];
  for (const [tick, side, code] of [
    [start + 179, -1, 'LLRR.LLR'],
    [right + 74, -1, 'LLRR.RR'],
    [left + 167, -1, 'LLRR.LL'],
    [right + 171, -1, 'LLRR.RR'],
  ] as const) {
    waitForSlot(s, tick - 1);
    const victim = marchingSheep(s, s.time + 0.55, side);
    const frame = playButtons(s);
    const hit = frame
      .filter((e) => e.type === 'hit')
      .find((e) => e.uid === victim.uid);
    assert.equal(hit?.footwork?.code, code);
    assert.equal(
      frame.filter((e) => e.type === 'kill' && e.uid === victim.uid).length,
      1,
    );
    if (hit?.footwork) blows.push(hit.footwork.code);
    paid.push(...receipts(frame));
  }
  assert.deepEqual(blows, ['LLRR.LLR', 'LLRR.RR', 'LLRR.LL', 'LLRR.RR']);
  assert.deepEqual(paid, ['LLRR.LLR', 'LLRR.RR', 'LLRR.LL']);
  assert.deepEqual(s.tally.recent, paid);
  assert.deepEqual(
    [s.tally.kills, s.tally.lastSpecial, nextSpecial(s), specialCharge(s)],
    [4, undefined, forecast, specialCost(s.stop)],
  );
  assert.deepEqual(
    s.meter.resting?.map((e) => e.ticks),
    [start, left, right].map((at) => commandRestTicks(s.stop) - (s.step - at)),
  );
  playButtons(s);
  assert.equal(s.meter.special, undefined);
  assert.equal(s.meter.guard?.untilTick, right + 172 + GUARD_TICKS);
  const again = furySim.create({ seed: s.seed, resume: checkpointOf(s) }, []);
  assert.equal(again.meter.special, undefined);
  assert.equal(again.meter.guard, undefined);
});

void test('a fast second page that ends earlier leaves the first finale live through its last attack', () => {
  const s = commandArena();
  const first = launch(s, 'LRXRR.RX');
  const second = launch(s, 'LLRR.LL');
  const t = first + commandShow('LRXRR.RX').ticks;
  assert.ok(second + commandShow('LLRR.LL').ticks < t);
  waitForSlot(s, t - 2);
  const enemy = marchingSheep(s, s.time + 0.8, -1);
  const act = s.meter.special;
  if (!act) assert.fail('Missing apocalypse');
  assert.equal(specialEndTick(act), t);
  const end = playButtons(s);
  assert.equal(
    end.filter((e) => e.type === 'hit').find((e) => e.uid === enemy.uid)
      ?.footwork?.code,
    'LRXRR.RX',
  );
  assert.deepEqual(receipts(end), ['LRXRR.RX']);
  playButtons(s);
  assert.equal(s.meter.guard?.untilTick, t + GUARD_TICKS);
});
