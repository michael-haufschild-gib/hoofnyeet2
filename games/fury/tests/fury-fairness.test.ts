import assert from 'node:assert/strict';
import test from 'node:test';
import { placeEnemy } from '../src/sim/combat/paths';
import { kickable } from '../src/sim/combat/kick';
import { createFury, tapFury } from '../src/sim/sim';
import { rampage, slay } from '../src/sim/combat/slay';
import { CONTACT, REACH, STRIKE } from '../src/sim/tuning';
import type { Enemy, FuryEvent, FuryState, Path } from '../src/sim/types/types';
import { bodyCount, coronersNote, pauseTip } from '../src/content/quips';
import { perfectBot, playFury, stepOnce } from './support/fury-bot';
import type { FuryAction } from '../src/sim/def';

/** Seconds a thumb needs between two taps on the same pad. */
const THUMB = 0.2;

function firstAttacker(seed: number) {
  const s = createFury({ seed });
  while (s.enemies.length === 0) stepOnce(s);
  const found = s.enemies[0];
  if (!found) throw new Error('nobody turned up to be kicked');
  return found;
}

function lateBy(template: Enemy, path: Path, v: number, late: number) {
  const e: Enemy = { ...template, path, v, at: 10, shove: null, wait: false };
  placeEnemy(e, 10 + late);
  return e.d;
}

/** Whoever is still walking in on the side of the kick that just landed. */
function onTheHeels(s: FuryState) {
  const { side, at } = s.pony.lastKick;
  return s.enemies.filter((e) => {
    if (e.side !== side || e.crossed || e.kind === 'vip' || e.hp <= 0)
      return false;
    const inbound = ['march', 'dash', 'swoop'].includes(e.path.type);
    return inbound && e.at < at + THUMB - 1e-6;
  });
}

void test('a tap a tenth of a second late still lands, however fast the attacker came in', () => {
  const template = firstAttacker(7);
  const paths: Path[] = [
    { type: 'march' },
    { type: 'dash' },
    { type: 'swoop' },
    { type: 'lunge', d: 320, span: 0.45 },
  ];
  for (const path of paths) {
    for (const v of [180, 420, 760, 1100, 1600]) {
      const label = path.type + ' at ' + v;
      assert.equal(lateBy(template, path, v, 0), STRIKE, label);
      const d = lateBy(template, path, v, 0.1);
      assert.ok(d > CONTACT, label + ' was already at ' + d.toFixed(1));
      assert.ok(d < STRIKE, label + ' never closed in');
    }
  }
});

void test('once a kick lands, nobody else walks in on that side faster than a thumb can tap', () => {
  let kicks = 0;
  for (const seed of [11, 2024]) {
    const s = createFury({ seed });
    let seen = s.pony.lastKick.at;
    playFury(s, (now) => {
      const kick = now.pony.lastKick;
      if (kick.at === seen) return now.stop >= 9;
      seen = kick.at;
      if (rampage(now)) return false;
      kicks += 1;
      const rushed = onTheHeels(now).map((e) => (e.at - kick.at).toFixed(3));
      assert.deepEqual(rushed, [], 'level ' + (now.stop + 1));
      return now.stop >= 9;
    });
    assert.equal(s.phase === 'dead', false, 'seed ' + seed + ' died');
  }
  assert.ok(kicks > 300, 'only ' + kicks + ' kicks were checked');
});

void test('the body count is remarked on once as it passes each round number, biggest first', () => {
  assert.equal(bodyCount(98, 99), null);
  assert.equal(bodyCount(99, 100)?.title, '100 BODIES');
  assert.equal(bodyCount(100, 101), null);
  assert.equal(bodyCount(90, 260)?.title, '250 BODIES');
  assert.equal(bodyCount(999, 1004)?.title, '1,000 BODIES');
  assert.ok((bodyCount(4999, 5000)?.sub.length ?? 0) > 3);
});

void test('the pause menu always has a line of advice, and cycles through all of it', () => {
  const tips = new Set<string>();
  for (let n = 0; n < 60; n += 1) {
    const tip = pauseTip(n);
    assert.ok(tip.length >= 12 && tip.length <= 80, tip);
    tips.add(tip);
  }
  assert.ok(tips.size >= 10, 'only ' + tips.size + ' different tips');
});

void test('the coroner tells a masher to stop mashing and a bystander to watch the pads', () => {
  const masher = createFury({ seed: 3 });
  masher.tally.whiffs = 30;
  masher.tally.hits = 9;
  assert.match(coronersNote(masher), /thin air 30 times/);
  const bystander = createFury({ seed: 3 });
  bystander.tally.hits = 2;
  assert.match(coronersNote(bystander), /pad lights up/);
  const sloppy = createFury({ seed: 3 });
  sloppy.tally.hits = 40;
  sloppy.tally.perfects = 10;
  assert.match(coronersNote(sloppy), /PERFECT/);
  const sharp = createFury({ seed: 3 });
  sharp.tally.hits = 40;
  sharp.tally.perfects = 36;
  assert.equal(coronersNote(sharp), pauseTip(0));
});

/** Seconds until an attacker walks into reach of an ordinary kick. */
function secondsOut(e: Enemy) {
  return (e.d - REACH) / Math.max(1, e.v);
}

/** Steps until somebody is between `least` and `most` seconds out of reach. */
function waitFor(s: FuryState, least: number, most: number) {
  for (let guard = 0; guard < 4000; guard += 1) {
    const found = s.enemies.find((e) => {
      const out = secondsOut(e);
      return e.path.type === 'march' && out >= least && out <= most;
    });
    if (found) return found;
    stepOnce(s);
  }
  throw new Error('nobody walked into range');
}

function kicksIn(events: readonly FuryEvent[]) {
  return events.flatMap((ev) => (ev.type === 'kick' ? [ev] : []));
}

function stepFor(s: FuryState, seconds: number) {
  const events: FuryEvent[] = [];
  const until = s.time + seconds;
  while (s.time < until) events.push(...stepOnce(s));
  return events;
}

void test('a swing already on its way when something else takes its target is not a whiff', () => {
  const s = createFury({ seed: 7 });
  const target = waitFor(s, 0.25, 0.4);
  const side = target.side;
  slay(s, target, 'perk', 'good');
  stepFor(s, 0.38);
  assert.equal(
    s.enemies.some((e) => kickable(s, e, side)),
    false,
  );
  tapFury(s, side);
  const [swing] = kicksIn(stepOnce(s));
  assert.equal(swing?.grade, 'good');
  assert.equal(s.tally.whiffs, 0);
  stepFor(s, 0.5);
  if (s.enemies.some((e) => kickable(s, e, side))) return;
  tapFury(s, side);
  assert.equal(kicksIn(stepOnce(s))[0]?.grade, 'whiff');
});

void test('a kick that spare eyes hold back ties up one leg, and still lands when its victim arrives', () => {
  const s = createFury({ seed: 7, perks: ['eyes'] });
  const target = waitFor(s, 0.2, 0.3);
  const side = target.side;
  const other = side === 1 ? -1 : 1;
  tapFury(s, side);
  assert.deepEqual(kicksIn(stepOnce(s)), []);
  assert.equal(s.pony.queued[side]?.bided, true);
  tapFury(s, side);
  tapFury(s, other);
  const [stray] = kicksIn(stepOnce(s));
  assert.equal(stray?.side, other, 'the other leg was judged at once');
  assert.equal(s.pony.queued[side]?.bided, true);
  assert.equal(s.pony.queued[other], null);
  const landed = kicksIn(stepFor(s, 0.5)).filter((kick) => kick.side === side);
  assert.equal(landed.length, 1);
  assert.notEqual(landed[0]?.grade, 'whiff');
  assert.equal(s.tally.kills, 1);
});

/** Taps `side`, steps once and returns the kicks that step produced. */
function tapAndStep(s: FuryState, side: 1 | -1) {
  tapFury(s, side);
  return kicksIn(stepOnce(s));
}

void test('alternating left and right taps sixty milliseconds apart each kick on the very next step, hit or miss', () => {
  const s = createFury({ seed: 7 });
  while (s.phase !== 'wave') stepOnce(s);
  for (let i = 0; i < 24; i += 1) {
    const side = i % 2 === 0 ? -1 : 1;
    const kicks = tapAndStep(s, side);
    assert.deepEqual(
      kicks.map((kick) => kick.side),
      [side],
      'tap ' + i + ' at ' + s.time.toFixed(3),
    );
    stepFor(s, 0.06);
  }
});

void test('hammering one key eight times a second kicks on the next step every time, even when every kick hits thin air', () => {
  const s = createFury({ seed: 7 });
  while (s.phase !== 'wave') stepOnce(s);
  s.stop = 8;
  for (let i = 0; i < 16; i += 1) {
    const kicks = tapAndStep(s, 1);
    assert.equal(kicks.length, 1, 'tap ' + i + ' at ' + s.time.toFixed(3));
    stepFor(s, 0.125);
  }
});

void test('a boss is only kicked once its lunge brings it close, never from its perch or the start of its lunge', () => {
  const s = createFury({ seed: 11 });
  const act = (action: FuryAction) => {
    if (action === 'L') tapFury(s, -1);
    if (action === 'R') tapFury(s, 1);
  };
  while (s.phase !== 'boss') {
    perfectBot(s, act);
    stepOnce(s);
  }
  const kickedAt: number[] = [];
  let last = -1;
  for (let i = 0; i < 2400; i += 1) {
    const boss = s.enemies.find((e) => e.kind === 'boss');
    if (!boss) break;
    if (s.time - last >= 0.1) {
      tapFury(s, boss.side);
      last = s.time;
    }
    const before = boss.d;
    const events = stepOnce(s);
    if (events.some((e) => e.type === 'hit' && e.kind === 'boss'))
      kickedAt.push(before);
  }
  assert.ok(kickedAt.length >= 3, 'hits ' + kickedAt.length);
  for (const d of kickedAt) assert.ok(d < 175, 'kicked at ' + d.toFixed(0));
  assert.equal(
    s.enemies.some((e) => e.kind === 'boss'),
    false,
    'the boss went down',
  );
});

void test('a late death before landing POWER recommends a short opener still available on Again', () => {
  const s = createFury({ seed: 3 });
  s.stop = 30;
  s.tally.whiffs = 18;
  assert.match(coronersNote(s), /Open with POWER #01 or #02/);
  s.checkpoint.resting = [{ code: 'LLRR.LL', ticks: 311 }];
  assert.match(coronersNote(s), /#02. YEET YEET POWER SPECIAL/);
  s.checkpoint.resting = [{ code: 'LLRR.RR', ticks: 1120 }];
  assert.match(coronersNote(s), /#01. HOOF HOOF POWER SPECIAL/);
  s.checkpoint.resting.push({ code: 'LLRR.LL', ticks: 45 });
  assert.match(coronersNote(s), /Both quick POWERS/);
  s.meter.scored = ['LLRR.LL'];
  assert.match(coronersNote(s), /thin air 18 times/);
});
