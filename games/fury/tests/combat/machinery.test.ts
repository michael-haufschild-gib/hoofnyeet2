import assert from 'node:assert/strict';
import test from 'node:test';
import { kickable } from '../../src/sim/combat/kick';
import { stepMissiles } from '../../src/sim/combat/missiles';
import { knockBack, placeEnemy, sampleEnemy } from '../../src/sim/combat/paths';
import { STEP, STRIKE } from '../../src/sim/tuning';
import type { Enemy, FuryState, Missile } from '../../src/sim/types/types';
import { marchingSheep } from './entrants';
import { venueTick, stageWave, venueEvents } from './venue-run';

function sheep(s: FuryState, d: number) {
  return marchingSheep(s, (d - STRIKE) / 200, 1);
}

function ram(s: FuryState, d: number, options: Partial<Missile> = {}) {
  const shot: Missile = {
    uid: 80,
    kind: 'drive',
    side: 1,
    d: d - 1,
    end: 550,
    pierce: 1,
    chain: 1,
    big: false,
    bounced: false,
    actor: 'sheep',
    ...options,
  };
  s.missiles.push(shot);
  stepMissiles(s);
  return shot;
}

function tank(s: FuryState, d: number) {
  const e = sheep(s, d);
  e.kind = 'tank';
  e.actor = 'cabinet';
  e.maxHp = 3;
  e.hp = 3;
  return e;
}

void test('the hearse press crushes one tank on a real drive’s first impact and sends the body on for one more hit', () => {
  const s = stageWave(13);
  const first = tank(s, 222);
  const second = tank(s, 237);
  const shot = ram(s, 222);
  assert.deepEqual(venueEvents(s.events), [
    {
      type: 'stage',
      action: 'press',
      uid: first.uid,
      source: shot.uid,
      x: 222,
      y: 0,
      side: 1,
    },
  ]);
  assert.equal(s.tally.kills, 1);
  assert.equal(shot.pierce, 1);
  stepMissiles(s);
  assert.equal(venueEvents(s.events).length, 1);
  assert.equal(second.hp, 2);
  assert.equal(shot.pierce, 0);
  assert.equal(s.missiles.length, 0);
  assert.deepEqual(
    s.events
      .filter((ev) => ev.type === 'kill')
      .map((ev) => [ev.uid, ev.cause, ev.chain]),
    [[first.uid, 'drive', 2]],
  );
});

void test('a first body hitting a grunt trips the chapel teeth once and the next grunt dies to its extra reach', () => {
  const s = stageWave(14);
  sheep(s, 205);
  sheep(s, 221);
  ram(s, 205);
  stepMissiles(s);
  assert.equal(s.tally.kills, 2);
  assert.equal(venueEvents(s.events).length, 1);
});

void test('hats, tricks, foul gas, bounces, offstage contacts and headliners never trip a press', () => {
  for (const mode of [
    'hat',
    'trick',
    'gas',
    'bounce',
    'far',
    'boss',
    'escort',
    'early',
    'lift',
    'second',
  ]) {
    const s = stageWave(mode === 'early' ? 1 : mode === 'lift' ? 15 : 13);
    const d = mode === 'far' ? 354 : 226;
    const e = tank(s, d);
    if (mode === 'boss') e.kind = 'boss';
    if (mode === 'hat') e.hard = true;
    if (mode === 'escort') s.phase = 'boss';
    ram(s, d, {
      kind: mode === 'gas' ? 'gas' : 'drive',
      bounced: mode === 'bounce',
      chain: mode === 'second' ? 2 : 1,
      ...(mode === 'trick' ? { cause: 'trick' } : {}),
    });
    assert.deepEqual(venueEvents(s.events), [], mode);
    assert.equal(e.hp, mode === 'hat' || mode === 'boss' ? 3 : 2, mode);
  }
});

function loft(s: FuryState, d: number) {
  const e = sheep(s, d);
  e.lift = true;
  placeEnemy(e, s.time);
  return e;
}

void test('a marked marcher rises and lands on the exact original beat at all interpolation times including slides', () => {
  const s = stageWave(15);
  const e = loft(s, 440);
  const same = sheep(s, 440);
  const spot = { x: 0, y: 0, d: 0, side: e.side };
  for (const d of [440, 330, 275, 243, 205, 166, 92, 76]) {
    const t = (440 - d) / e.v;
    sampleEnemy(e, t, spot);
    placeEnemy(e, t);
    placeEnemy(same, t);
    assert.deepEqual(
      [spot.x, spot.y, spot.d, spot.side],
      [e.x, e.y, e.d, e.side],
    );
    assert.equal(e.d, same.d);
    assert.equal(e.at, same.at);
    if (d === 275) assert.equal(e.y, 165);
    if (d <= 205 || d === 440) assert.equal(e.y, 0);
    assert.equal(kickable(s, e, 1), e.d <= 124);
  }
  const airborne = loft(s, 275);
  knockBack(airborne, s.time, airborne.at + 0.35);
  sampleEnemy(airborne, s.time, spot);
  assert.equal(spot.y, 165);
});

void test('a drive passes below the crest and a boosted hoof catches the rider on the way down', () => {
  for (const d of [418, 275, 188]) {
    const s = stageWave(15);
    const e = loft(s, d);
    ram(s, d);
    assert.equal(s.enemies.includes(e), d === 275);
    if (d !== 275) continue;
    s.meter.until = 3;
    s.mods.reach = 1.25;
    assert.equal(kickable(s, e, 1), false);
    for (let i = 0; i < 25; i++) venueTick(s);
    const events = venueTick(s, 'R');
    const hit = events.find((ev) => ev.type === 'hit');
    assert.equal(hit?.uid, e.uid);
    assert.ok(hit && hit.y > 90 && hit.y < 110);
    assert.ok(hit && hit.x <= 232.5);
    assert.equal(s.tally.kills, 1);
  }
});

void test('a visible updraft reports the real feet of one marked enemy on the way up and leaves its neighbour grounded', () => {
  const s = stageWave(17);
  const e = loft(s, 442);
  const other = sheep(s, 442);
  const lifts: number[] = [];
  for (let i = 0; i < 200; i++) {
    for (const ev of venueEvents(venueTick(s))) {
      assert.equal(ev.action, 'lift');
      assert.equal(ev.x, e.x);
      assert.equal(ev.y, e.y);
      assert.ok(ev.x <= 300 && ev.y > 120);
      lifts.push(ev.uid);
    }
    assert.equal(other.y, 0);
  }
  assert.deepEqual(lifts, [e.uid]);
});

function boot(s: FuryState) {
  const source = sheep(s, 120);
  const rear = sheep(s, 244);
  rear.hard = true;
  return { source, rear };
}

function shoveEvent(action: 'gust' | 'shove', source: Enemy, rear: Enemy) {
  return [
    {
      type: 'stage',
      action,
      source: source.uid,
      uid: rear.uid,
      side: rear.side,
      x: rear.x,
      y: rear.y,
    },
  ];
}

void test('a stage gust uses level-relative connected kicks and delays one visible marcher without damage or a lost hat', () => {
  const s = stageWave(28);
  s.tally.hits = 15;
  s.checkpoint.tally.hits = 15;
  const { source, rear } = boot(s);
  const later = sheep(s, 330);
  const at = rear.at;
  const out = venueTick(s, 'R');
  assert.deepEqual(venueEvents(out), shoveEvent('gust', source, rear));
  assert.equal(rear.at, at + 55 / rear.v);
  assert.deepEqual(rear.shove, { from: rear.d, at: STEP });
  assert.equal(rear.hard, true);
  assert.equal(rear.hp, 1);
  assert.equal(later.shove, null);
  assert.equal(s.tally.hits, 16);
  assert.equal(s.tally.kills, 1);
});

void test('empty swings, prizes, other lanes, offstage bodies and rear arrivals with no room never trigger gusts', () => {
  for (const mode of [
    'whiff',
    'prize',
    'left',
    'far',
    'tight',
    'boss',
    'early',
  ]) {
    const s = stageWave(mode === 'early' ? 4 : 28);
    if (mode === 'boss') s.phase = 'boss';
    const { source, rear } = boot(s);
    if (mode === 'whiff') s.enemies.shift();
    if (mode === 'prize') source.kind = 'pinata';
    if (mode === 'left') rear.side = -1;
    if (mode === 'far') rear.at += 0.5;
    if (mode === 'tight') {
      const follower = sheep(s, 246);
      follower.kind = 'bomber';
    }
    const at = rear.at;
    assert.deepEqual(venueEvents(venueTick(s, 'R')), [], mode);
    assert.equal(rear.at, at, mode);
  }
});

void test('the pirate’s Bellows on an empty barrel knock one victim back even on gust turf and never double up', () => {
  const s = stageWave(19);
  const { source, rear } = boot(s);
  source.kind = 'bellows';
  source.actor = 'ballcock';
  const at = rear.at;
  const events = venueTick(s, 'R');
  assert.deepEqual(venueEvents(events), shoveEvent('shove', source, rear));
  assert.equal(rear.at, at + 55 / rear.v);
  assert.equal(s.tally.kills, 1);
});
