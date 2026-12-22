import assert from 'node:assert/strict';
import test from 'node:test';
import { entryTime } from '../../src/sim/chart/compose';
import { PERCH, wound } from '../../src/sim/combat/blast';
import { kickable } from '../../src/sim/combat/kick';
import { bossAct } from '../../src/sim/content/bosses';
import { STEP } from '../../src/sim/tuning';
import type { FuryState } from '../../src/sim/types/types';
import { marchingSheep, playButtons } from '../combat/entrants';
import { bossBout, expectedRunUp } from '../combat/late-cast';
import { stepOnce } from '../support/fury-bot';

const FEATURES = [37, 42, 47, 52, 57, 62, 67];

function opening(level: number, clock = 0) {
  const { s } = bossBout(level - 1, 11, clock);
  s.pony.invuln = s.time + 15;
  return s;
}

function firstCharge(s: FuryState) {
  for (let tick = 0; tick < 440; tick++) {
    const warnings = stepOnce(s).filter((ev) => ev.type === 'windup');
    if (!warnings.length || !s.duel) continue;
    assert.equal(warnings.length, 2);
    const [first, last] = s.enemies.filter((e) => e.kind === 'boss');
    if (!first || !last) assert.fail('missing headliners');
    assert.equal(first.side, -last.side);
    assert.equal(first.at, last.at);
    assert.equal(first.d, PERCH);
    assert.equal(last.d, PERCH);
    return { first, last };
  }
  assert.fail('missing paired charge');
}

function onTheBeat(s: FuryState) {
  const pair = firstCharge(s);
  while (s.time + STEP < pair.first.at) stepOnce(s);
  return pair;
}

function score(level: number, clock: number) {
  const s = opening(level, clock);
  const cues = [];
  for (let i = 0; i < 1190; i++) {
    for (const ev of stepOnce(s)) {
      if (ev.type === 'shot') cues.push([i, ev.owner]);
      if (ev.type !== 'windup') continue;
      const e = s.enemies.find((n) => n.uid === ev.uid);
      if (!e || e.path.type !== 'lunge') assert.fail('unplanted charge');
      assert.equal(e.path.span, expectedRunUp(e));
      assert.ok(ev.at - s.time - e.path.span >= 0.22 - 1e-7);
      assert.equal(kickable(s, e, e.side), false);
      cues.push([i, ev.uid, Math.round((ev.at - s.time) * 1e6)]);
    }
  }
  return cues;
}

void test('late duels keep the same throws and paired windups at either campaign clock origin', () => {
  for (const level of FEATURES) {
    const start = score(level, 0);
    assert.ok(start.length >= 6);
    assert.deepEqual(start, score(level, 151557));
  }
});

void test('an ordinary two-foot kick sends both bosses back from their real contact points', () => {
  for (const level of FEATURES) {
    const s = opening(level);
    const { first, last } = onTheBeat(s);
    const before = s.tally.hits;
    const events = playButtons(s, 'L', 'R');
    assert.equal(s.tally.hits - before, 2);
    assert.equal(
      events.filter((e) => e.type === 'hit' && e.kind === 'boss').length,
      2,
    );
    for (const boss of [first, last]) {
      if (boss.bout?.kind === 'wheel') {
        assert.equal(boss.bout.move, 'slow');
        assert.equal(boss.bout.taps, 1);
        assert.equal(boss.path.type, 'lunge');
      } else assert.equal(boss.path.type, 'hold');
      assert.equal(boss.shove?.from, boss.d);
    }
  }
});

void test('only a second barrel reloads after the opening shove and the next charge keeps both lanes', () => {
  for (const level of FEATURES) {
    const s = opening(level);
    const { first, last } = onTheBeat(s);
    playButtons(s, 'L', 'R');
    const owners = [];
    for (let tick = 0; tick < 440; tick++) {
      const events = stepOnce(s);
      for (const ev of events) if (ev.type === 'shot') owners.push(ev.owner);
      if (events.some((ev) => ev.type === 'windup')) break;
    }
    assert.deepEqual(
      owners,
      [first, last].filter((e) => bossAct(e.actor).second).map((e) => e.uid),
    );
    assert.equal(first.path.type, 'lunge');
    assert.equal(first.at, last.at);
  }
});

void test('two unanswered charges on the same tick cost exactly one heart', () => {
  for (const level of FEATURES) {
    const s = opening(level);
    const { first, last } = onTheBeat(s);
    const hearts = s.pony.hearts;
    assert.equal(first.v, last.v);
    const slow = first.v * 0.3 < 85;
    const due = Math.ceil(
      (first.at + 24 / Math.min(90, first.v * 0.3) - s.time) / STEP - 1e-7,
    );
    s.pony.invuln = 0;
    for (let i = 0; i < 36; i++) stepOnce(s);
    if (slow) {
      assert.equal(s.pony.hearts, hearts);
      for (let i = 36; i < due; i++) stepOnce(s);
    }
    assert.equal(s.pony.hearts, hearts - 1);
  }
});

void test('a simultaneous knockout identifies the retained body before the winner and pays twice', () => {
  for (const level of FEATURES) {
    const s = opening(level);
    const { first, last } = onTheBeat(s);
    first.hp = 1;
    last.hp = 1;
    const events = playButtons(s, 'L', 'R');
    const exits = events.flatMap((e) =>
      e.type === 'kill' && e.duel ? [e.duel] : [],
    );
    assert.deepEqual(exits, [
      { stage: 'rail', tick: s.step },
      { stage: 'clash', tick: s.step },
    ]);
    assert.equal(s.tally.bosses, 2);
    assert.equal(s.phase, 'clear');
  }
});

void test('a live pig or one still on the bill keeps its ordinary slot and remaining flips', () => {
  for (const level of FEATURES) {
    const s = opening(level);
    const pig = marchingSheep(s, s.time + 2.75, -1);
    Object.assign(pig, { kind: 'pinata', actor: 'piggy', flips: 3, v: 170 });
    for (let i = 0; i < 274; i++) stepOnce(s);
    assert.equal(s.duel, undefined);
    assert.equal(s.enemies.includes(pig), true);
    assert.equal(pig.flips, 3);
    const incoming = opening(level);
    const note = incoming.chart[0];
    if (!note) assert.fail('missing escort');
    Object.assign(note, { kind: 'pinata', actor: 'piggy', flips: 5 });
    const at = note.at;
    const due = entryTime(note);
    while (incoming.time < due - 1e-6) stepOnce(incoming);
    assert.equal(note.at, at);
    assert.equal(incoming.duel, undefined);
  }
});

void test('a pig between knocks cashes out once and the original clear ends after 414 ticks', () => {
  for (const level of FEATURES) {
    const s = opening(level);
    const { first, last } = firstCharge(s);
    const pig = marchingSheep(s, s.time + 1.4, -1);
    Object.assign(pig, { kind: 'pinata', actor: 'piggy', flips: 3 });
    const before = s.tally.hits;
    assert.equal(wound(s, first, first.hp, 'kick', 'perfect'), true);
    const t = s.step;
    for (let i = 0; i < 5; i++) stepOnce(s);
    assert.equal(s.enemies.includes(pig), true);
    assert.equal(s.tally.bosses, 1);
    assert.equal(wound(s, last, last.hp, 'special', 'perfect'), true);
    const events = stepOnce(s);
    const ev = events.find((e) => e.type === 'kill' && e.uid === last.uid);
    if (ev?.type !== 'kill') assert.fail('missing second knockout');
    assert.deepEqual(ev.duel, { stage: 'clash', tick: t + 5 });
    assert.equal(s.tally.hits, before);
    assert.equal(
      events.filter((e) => e.type === 'kill' && e.uid === pig.uid).length,
      1,
    );
    assert.equal(s.tally.bosses, 2);
    assert.equal(s.phase, 'clear');
    const start = s.step;
    for (let i = 0; i < 414; i++) stepOnce(s);
    assert.equal(s.step - start, 414);
    assert.equal(s.duel, undefined);
  }
});

void test('a lethal opening super bursts only a loaded barrel and the surviving boss plays its own routine', () => {
  for (const level of FEATURES) {
    const { s } = bossBout(level - 1, 11, 0, ['auditor']);
    s.pony.invuln = s.time + 15;
    const first = s.enemies[0];
    if (!first) assert.fail('missing first boss');
    const armed = first.ammo > 0;
    s.meter.armed = true;
    s.meter.meter = 1;
    s.meter.weapon = 'nuke';
    const events = playButtons(s, first.side === 1 ? 'R' : 'L');
    for (let i = 0; i < 320; i++) events.push(...stepOnce(s));
    const kills = events.filter(
      (e) => e.type === 'kill' && e.uid === first.uid,
    );
    assert.equal(kills.length, 1);
    assert.equal(
      kills.some((ev) => ev.type === 'kill' && ev.backfire !== undefined),
      armed,
    );
    assert.equal(s.duel, undefined);
    assert.equal(s.enemies.filter((e) => e.kind === 'boss').length, 1);
  }
});

void test('ordinary duets and solo finales retain their authored routines between the seven features', () => {
  for (let level = 36; level <= 72; level++) {
    if (FEATURES.includes(level)) continue;
    const s = opening(level);
    for (let i = 0; i < 370; i++) stepOnce(s);
    assert.equal(s.duel, undefined);
    assert.equal(
      s.enemies.filter((e) => e.kind === 'boss').length,
      level % 12 === 0 ? 1 : 2,
    );
  }
});

function duetBarrages(level: number, clock: number) {
  const s = opening(level, clock);
  s.pony.invuln = s.time + 30;
  const [first, last] = s.enemies;
  if (!first || !last) assert.fail('missing duellists');
  const bill = [first.uid, last.uid];
  const shots: number[][] = [];
  const bookings = new Map<number, number>();
  let charges = 0;
  for (let tick = 0; tick < 2700 && charges < 7; tick++) {
    const events = stepOnce(s);
    const warnings = events.filter((e) => e.type === 'windup');
    if (warnings.length && s.duel) {
      assert.deepEqual(
        warnings.map((e) => e.uid),
        bill,
      );
      assert.equal(first.at, last.at);
      charges++;
    }
    for (const e of events) {
      if (e.type !== 'shot' && e.type !== 'windup') continue;
      const live = s.enemies.find((a) => a.uid === e.uid);
      if (!live) assert.fail('missing booking');
      const due = bookings.get(live.side) ?? 0;
      assert.ok(live.at - due >= 0.205 - 1e-7);
      bookings.set(live.side, live.at);
      if (e.type !== 'shot') continue;
      (shots[charges] ??= []).push(e.owner);
    }
  }
  assert.equal(charges, 7);
  assert.deepEqual(shots[3], bill, 'first encore at ' + level);
  assert.deepEqual(shots[6], [last.uid, first.uid], 'reply at ' + level);
  return shots;
}

void test('every third joint charge earns a two-way volley that trades the lead and keeps the lanes open', () => {
  for (const level of [...FEATURES, 102, 127, 197]) {
    assert.deepEqual(duetBarrages(level, 0), duetBarrages(level, 151557));
  }
});

void test('the surviving duellist returns to its own attacks without invading the pressed partner’s lane', () => {
  for (const level of [52, 102])
    for (const slot of [0, 1]) {
      const s = opening(level);
      const { first, last } = firstCharge(s);
      const trapped = slot === 0 ? last : first;
      const solo = slot === 0 ? first : last;
      const lane = solo.side;
      assert.equal(wound(s, trapped, trapped.hp, 'kick', 'perfect'), true);
      let shots = 0;
      let warnings = 0;
      for (let tick = 0; tick < 1360; tick++) {
        for (const ev of stepOnce(s)) {
          if (ev.type === 'shot') {
            assert.equal(ev.owner, solo.uid);
            shots++;
          }
          if (ev.type === 'windup') {
            assert.equal(ev.uid, solo.uid);
            warnings++;
          }
        }
        assert.equal(solo.side, lane);
        assert.equal(s.chart.length, 0);
      }
      if (level === 52) assert.ok(shots >= 2, solo.actor + ' stopped firing');
      else {
        assert.equal(shots, 0, 'a stranded physical fighter grew a cannon');
        assert.ok(warnings >= 4, solo.actor + ' abandoned the rail');
      }
      assert.ok(warnings >= 2, solo.actor + ' stopped charging');
      assert.equal(wound(s, solo, solo.hp, 'return', 'perfect'), true);
      const kill = stepOnce(s).find(
        (ev) => ev.type === 'kill' && ev.uid === solo.uid,
      );
      if (kill?.type !== 'kill') assert.fail('missing release');
      assert.equal(kill.duel?.stage, 'clash');
      assert.equal(s.phase, 'clear');
    }
});
