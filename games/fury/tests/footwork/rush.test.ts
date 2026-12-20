import assert from 'node:assert/strict';
import test from 'node:test';
import { entryTime } from '../../src/sim/chart/compose';
import { commandShow } from '../../src/sim/types/command';
import { GUARD_TICKS } from '../../src/sim/combat/special';
import { STEP } from '../../src/sim/tuning';
import type { FuryState, Note, Side } from '../../src/sim/types/types';
import { chargedWave, marchingSheep, playButtons } from '../combat/entrants';

const beat = 1 / 3;

function note(at: number, side: Side = 1, v = 200): Note {
  return {
    at,
    side,
    v,
    kind: 'grunt',
    actor: 'sheep',
    hp: 1,
    flips: 0,
    ammo: 0,
    cloak: false,
    wait: false,
    size: 1,
  };
}

function stage(...chart: Note[]) {
  const s = chargedWave();
  s.grid.beat = beat;
  s.stop = 3;
  s.chart.push(...chart);
  return s;
}

function until(s: FuryState, tick: number) {
  while (s.step < tick && s.phase !== 'dead') playButtons(s);
}

function release(s: FuryState, hit = true) {
  for (const [i, key] of (['L', 'R', 'R', 'L', 'P', 'R'] as const).entries()) {
    until(s, 20 * (i < 4 ? i : i + 1));
    playButtons(s, key);
  }
  until(s, 140);
  if (hit) marchingSheep(s, s.time + STEP, -1);
  return playButtons(s, 'S');
}

function hit(s: FuryState, side: Side) {
  marchingSheep(s, s.time + STEP, side);
  playButtons(s, side === 1 ? 'R' : 'L');
}

function primed(...notes: Note[]) {
  const s = stage(...notes);
  hit(s, -1);
  until(s, 40);
  hit(s, 1);
  until(s, 80);
  return s;
}

void test('a third PERFECT in a clean run moves every waiting attacker one beat with the same entry order and travel', () => {
  const head = note(8);
  const fast = note(7.5, -1, 360);
  const s = primed(head, fast);
  const original = structuredClone(s.chart);
  assert.deepEqual(
    s.chart.map((n) => n.at),
    [8, 7.5],
  );
  hit(s, -1);
  assert.equal(s.tally.combo, 3);
  assert.deepEqual(
    s.chart,
    original.map((n) => ({ ...n, at: n.at - beat })),
  );
  assert.ok(entryTime(head) < entryTime(fast));
  until(s, 140);
  assert.deepEqual(
    s.chart.map((n) => n.at),
    [8 - beat, 7.5 - beat],
  );
});

void test('a paid move lets the next enemy walk in while guarding, never moving the enemy again or touching its travel speed', () => {
  const early = note(5.1);
  const late = note(9, -1);
  const s = stage(early, late);
  const events = release(s);
  assert.deepEqual(
    events.filter((e) => e.type === 'footwork'),
    [{ type: 'footwork', code: 'LRRL.RR', side: -1, points: 4000 }],
  );
  const end = s.step + commandShow('LRRL.RR').ticks + GUARD_TICKS;
  assert.deepEqual(
    s.chart.map((n) => n.at),
    [5.1 - beat, 9 - beat],
  );
  const entry = Math.ceil(entryTime(early) / STEP);
  assert.ok(entry < end);
  assert.ok(early.at > end * STEP + 0.28);
  until(s, entry);
  assert.equal(s.enemies[0]?.at, early.at);
  assert.equal(s.enemies[0]?.born, s.time);
  assert.equal(s.enemies[0]?.v, 200);
  assert.equal(late.at, 9 - beat - beat);
  until(s, end);
  assert.equal(s.enemies[0]?.at, 5.1 - beat);
  assert.equal(late.at, 9 - beat - beat);
});

void test('a command keeps its full ending and reaction time, shifting the next offstage group past the early threat', () => {
  const protectedCall = note(4);
  const following = note(5.2);
  const s = stage(protectedCall, following);
  release(s);
  assert.deepEqual(
    s.chart.map((n) => n.at),
    [4, 5.2 - beat],
  );
  const entry = Math.ceil(entryTime(protectedCall) / STEP);
  until(s, entry);
  assert.equal(s.enemies[0]?.at, 4);
  assert.equal(s.meter.special?.footwork?.code, 'LRRL.RR');
  assert.equal(following.at, 5.2 - beat - beat);
});

void test('a plain special, dry command and empty stage never collect an earlier arrival', () => {
  const plain = stage(note(8));
  marchingSheep(plain, STEP, -1);
  playButtons(plain, 'S');
  const dry = stage(note(8));
  release(dry, false);
  const idle = stage(note(8));
  for (const s of [plain, dry, idle]) {
    until(s, 500);
    assert.deepEqual(s.chart, [note(8)]);
  }
  assert.equal(plain.tally.lastSpecial?.uses, 1);
  assert.equal(dry.tally.lastSpecial, undefined);
});

void test('a paid guard save advances the next entrance once', () => {
  const s = stage(note(9));
  release(s, false);
  until(s, s.step + commandShow('LRRL.RR').ticks);
  marchingSheep(s, s.time - 0.28, 1);
  const saved = playButtons(s);
  assert.equal(saved.find((e) => e.type === 'bonk')?.guarded, 'saved');
  assert.deepEqual(s.chart, [note(9 - beat)]);
  until(s, 500);
  assert.deepEqual(s.chart, [note(9 - beat)]);
  assert.equal(s.tally.hurts, 0);
});

void test('a later entrant due on the same leg reserves a quarter second behind a live body', () => {
  for (const side of [-1, 1] as const) {
    const first = note(4, -1);
    const second = note(80 * STEP + 2.55, side, 360);
    const s = primed(first, second);
    assert.ok(entryTime(first) < entryTime(second));
    const live = marchingSheep(s, s.time + 2, 1);
    const at = live.at;
    hit(s, -1);
    assert.equal(live.at, at);

    const earlier = side === 1 ? beat * 0.75 : beat;
    assert.equal(first.at, 4 - earlier);
    assert.equal(second.at, 80 * STEP + 2.55 - earlier);
    assert.ok(second.at - live.at >= (side === 1 ? 0.25 : 0.07));
  }
});

void test('a nearly entering group stays put while a separate group moves earlier in the same clean finish', () => {
  const fixed = note(3.1);
  const first = note(3.8, -1);
  const last = note(4.3);
  const s = primed(fixed, first, last);
  hit(s, -1);
  assert.deepEqual(
    s.chart.map((n) => n.at),
    [3.1, 3.8 - beat, 4.3 - beat],
  );
});

void test('a simultaneous pair, tandem and piggybank act cannot be pulled apart by a clean finish', () => {
  for (const act of ['kiss', 'tandem', 'bank'] as const) {
    const lead = note(3.1);
    const pair = note(3.1, -1);
    const s = primed(lead, pair);
    if (act === 'kiss') {
      Object.assign(lead, { kind: 'pinata', actor: 'braces' });
      Object.assign(pair, { kind: 'pinata', actor: 'frenchie' });
    } else if (act === 'tandem') {
      Object.assign(lead, { kind: 'tandem', link: 1 });
      Object.assign(pair, { kind: 'tandem', link: 1, at: lead.at + beat });
    } else {
      Object.assign(lead, { kind: 'pinata', actor: 'piggy' });
      pair.at = lead.at + beat * 3;
      s.chart.push(note(lead.at + beat * 5));
    }
    const before = structuredClone(s.chart);
    hit(s, -1);
    assert.deepEqual(s.chart, before, act);
  }
});

void test('lessons, automatic PERFECTs and an unclean finish leave the chart intact', () => {
  for (const state of ['lesson', 'rage', 'scuff'] as const) {
    const s = primed(note(8));
    if (state === 'lesson') s.stop = 2;
    if (state === 'rage') s.meter.until = s.time + 1;
    if (state === 'scuff') s.pony.scuffedUntil = { 1: s.time + 0.32 };
    hit(s, -1);
    assert.equal(s.chart[0]?.at, 8, state);
  }
});

void test('mercy preserves a reaction after cover and an attacker already inside it', () => {
  const early = note(3.8);
  const late = note(4.5);
  const s = primed(early, late);
  s.pony.invuln = 3.6;
  hit(s, -1);
  assert.equal(early.at, 3.8);
  assert.equal(late.at, 4.5 - beat);
  assert.equal(s.pony.invuln, 3.6);
});

function boss(start: number, stop: number) {
  const s = stage();
  s.wave = 1;
  s.stop = stop;
  s.step = start;
  s.time = start * STEP;
  until(s, start + 49);
  assert.equal(s.phase, 'boss');
  const relative = (at: number) => Math.round((at - s.time) * 1e6);
  return {
    cast: s.enemies.map((e) => [e.actor, e.side, e.ammo, relative(e.next)]),
    escort: s.chart.map((n) => ({ ...n, at: relative(n.at) })),
  };
}

void test('a faster clear draws the same paired bosses with the same opening volley deadlines and escort', () => {
  const regular = boss(2750, 30);
  assert.equal(regular.cast.length, 2);
  assert.ok(regular.escort.length > 3);
  assert.deepEqual(boss(2630, 30), regular);
  assert.deepEqual(boss(2406, 3), boss(2526, 3));
});

void test('an unspent allowance ends with its own wave and never pulls an escort or the next wave', () => {
  for (const wave of [0, 1]) {
    const s = stage(note(4));
    s.wave = wave;
    release(s);
    assert.equal(s.rushQuarters, 16);
    until(s, 210);
    assert.equal(s.enemies.length, 1);
    assert.equal(s.rushQuarters, undefined);
    until(s, 480);
    playButtons(s, 'R');
    assert.equal(s.phase, 'lull');
    until(s, 529);
    assert.equal(s.phase, wave ? 'boss' : 'wave');
    assert.equal(s.rushQuarters, undefined);
  }
});

void test('a lingering view event cannot refill a paid allowance on the following combat tick', () => {
  const s = stage(note(9));
  const events = release(s);
  until(s, 470);
  assert.equal(s.chart[0]?.at, 9 - beat);
  s.events.push(...events);
  playButtons(s, 'L');
  assert.equal(s.chart[0]?.at, 9 - beat);
  assert.equal(s.rushQuarters, 12);
});
