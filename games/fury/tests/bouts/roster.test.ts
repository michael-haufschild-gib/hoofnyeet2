import assert from 'node:assert/strict';
import test from 'node:test';
import { entryTime } from '../../src/sim/chart/compose';
import { REALMS } from '../../src/sim/content/realms';
import type { Enemy, FuryState } from '../../src/sim/types/types';
import { barrelBout, bossBout, bossLaunch, ENCORES } from '../combat/late-cast';
import { stepOnce } from '../support/fury-bot';
import { playButtons } from '../combat/entrants';

// Both rounds can belong to the same boss. Match every launch by ticket.
function openingShots(s: FuryState, weapons: Map<string, string>) {
  const loads = new Map(
    s.enemies.map((e) => [e.uid, { actor: e.actor, left: e.ammo }]),
  );
  const tickets = new Set<number>();
  for (let tick = 0; tick < 240; tick++) {
    for (const event of stepOnce(s)) {
      if (event.type !== 'shot') continue;
      const load = loads.get(event.owner);
      if (!load || !load.left)
        assert.fail('unexpected shot from ' + event.owner);
      const shot = s.enemies.find((e) => e.uid === event.uid);
      if (shot?.kind !== 'shot')
        assert.fail('missing round from ' + load.actor);
      assert.equal(shot.owner, event.owner);
      assert.equal(shot.born, s.time);
      assert.equal(shot.actor, weapons.get(load.actor));
      assert.equal(tickets.has(shot.uid), false, 'duplicate shot ' + shot.uid);
      tickets.add(shot.uid);
      load.left--;
    }
    for (const e of s.enemies)
      if (e.kind === 'shot')
        assert.ok(tickets.has(e.uid), 'unannounced ' + e.actor);
  }
  for (const load of loads.values())
    assert.equal(load.left, 0, 'unfired round from ' + load.actor);
}

void test('all 37 staged barrels fire their own ammunition, including the previous world’s guest at a duet', () => {
  const cast = ammunition();
  const doubles = new Set([
    'popcorn',
    'blender',
    'toasterBoss',
    'dove',
    'claw',
    'codfish',
    'blueSun',
    'brenda',
  ]);
  const seen = new Set<string>();
  for (let stop = 0; stop <= 36; stop++) {
    const { s } = barrelBout(stop);
    assert.deepEqual(
      s.enemies.map((e) => e.actor),
      bill(stop).map(([actor]) => actor),
    );
    for (const boss of s.enemies) {
      assert.equal(boss.ammo, doubles.has(boss.actor) ? 2 : 1, boss.actor);
      seen.add(boss.actor);
    }
    openingShots(s, cast);
  }
  assert.equal(cast.size, 37);
  assert.deepEqual(seen, new Set(cast.keys()));
});

void test('the lead weapon or tower bearers reach the pony before the independent escort appears', () => {
  for (const stop of [1, 2, 3, 7, 8, 19, 25, 46, 55]) {
    const { s, host } = bossBout(stop);
    const entrance = Math.min(...s.chart.map(entryTime));
    const pitch = !!host.ammo;
    if (pitch) {
      const opening = bossLaunch(s, host);
      assert.ok(opening.at < entrance, host.actor + ' gets the opening shot');
    }
    let windup = false;
    while (s.time < entrance) {
      const events = stepOnce(s);
      if (events.some((ev) => ev.type === 'windup' && ev.uid === host.uid)) {
        if (host.bout?.kind === 'tower') {
          const feet = s.enemies.filter(
            (e) => e.job === 'support' && e.owner === host.uid,
          );
          assert.equal(feet.length, 2);
          for (const foot of feet) assert.ok(foot.at < entrance);
          assert.ok(host.at > (feet[1]?.at ?? host.at));
        } else if (!pitch)
          assert.ok(
            host.at < entrance,
            host.actor + ' gets the opening strike',
          );
        windup = true;
        break;
      }
    }
    assert.equal(windup, true, host.actor + ' winds up alone');
    assert.ok(entrance < s.since + 6, host.actor + ' has timely backup');
  }
});

function ammunition() {
  const cast = new Map<string, string>(REALMS.map((r) => [r.boss, r.shot]));
  cast.set('sun', 'sun');
  for (const [boss, ammo] of ENCORES) cast.set(boss, ammo);
  return cast;
}

// This bill is deliberately independent of content/fights and of the barrel fixture.
const lead = [
  'baler',
  'jaws',
  'piano',
  'officeGoose',
  'mothership',
  'reaper',
  'lobster',
  'turkey',
  'boar',
  'diva',
  'appendix',
  'sun',
];
const jobs = [
  'pitch',
  'pitch',
  'pitch',
  'tower',
  'hatch',
  'box',
  'box',
  'wheel',
  'wheel',
  'tower',
  'hatch',
  'pitch',
  'cart',
  'box',
  'hatch',
  'wheel',
  'box',
  'box',
  'hatch',
  'wheel',
  'suit',
  'tower',
  'box',
  'pitch',
  'tower',
  'pitch',
  'pitch',
  'pitch',
  'wheel',
  'suit',
  'tower',
  'pan',
  'wheel',
  'tower',
  'wheel',
  'box',
];
const names = lead.concat(ENCORES.map(([actor]) => actor));

function bill(stop: number) {
  const place = stop < 12 ? stop : 12 + ((stop - 12) % 24);
  const actor = names[place];
  const cast = [[actor, jobs[place]]];
  if (stop < 8 || stop % 12 === 11) return cast;
  const guest = stop % 12 === 0 ? 'cuckoo' : names[place - 1];
  let job = 'second';
  if (guest === 'sugar' || guest === 'claw') job = 'pitch';
  if (actor === 'organCart') job = 'cart';
  if (actor === 'chef' && stop >= 36) job = 'pan';
  cast.push([guest, job]);
  return cast;
}

void test('all 376 live roles use their billed attack and only the 52 armed principals launch an opening round', () => {
  const counts: Record<string, number> = {};
  const weapons = ammunition();
  for (let stop = 0; stop < 200; stop++) {
    const { s } = bossBout(stop);
    const players = s.enemies.slice();
    const cast = players.map((e) => [e.actor, e.bout?.kind ?? 'pitch']);
    assert.deepEqual(cast, bill(stop), 'level ' + (stop + 1));
    for (const e of players) {
      const job = e.bout?.kind ?? 'pitch';
      counts[job] = (counts[job] ?? 0) + 1;
      const two = e.actor === 'claw' || e.actor === 'blueSun';
      assert.equal(e.ammo, e.bout ? 0 : two ? 2 : 1, e.actor);
    }
    openingShots(s, weapons);
  }
  assert.deepEqual(counts, {
    pitch: 52,
    box: 41,
    wheel: 40,
    tower: 33,
    hatch: 18,
    cart: 16,
    suit: 16,
    pan: 15,
    second: 145,
  });
});

function declined(level: number, seed: number, release: number) {
  const { s, host } = bossBout(level - 1, seed);
  for (let tick = 1; tick <= release; tick++) {
    for (const event of stepOnce(s)) {
      if (event.type === 'shot') assert.notEqual(event.owner, host.uid);
    }
  }
  assert.equal(s.phase, 'boss');
  assert.equal(host.bout?.dislodged, undefined);
  assert.equal(host.ammo, 0);
}

function counter(
  level: number,
  seed: number,
  hits: number[],
  help: [number, 'L' | 'R'][],
  release: number,
  answer: number,
) {
  const { s, host } = bossBout(level - 1, seed);
  const hoof = host.side === 1 ? 'R' : 'L';
  let ticket = 0;
  let projectile: Enemy['actor'] | undefined;
  const returns = [];
  for (let tick = 1; tick <= answer; tick++) {
    const primary = hits.some((at) => at === tick);
    const escort = help.find(([at]) => at === tick)?.[1];
    const events =
      primary || tick === answer
        ? playButtons(s, hoof)
        : escort
          ? playButtons(s, escort)
          : stepOnce(s);
    if (primary)
      assert.equal(events.find((ev) => ev.type === 'hit')?.uid, host.uid);
    for (const event of events) {
      if (event.type === 'hit' && event.returned) {
        returns.push([tick, event.uid, event.returned, event.grade]);
      }
      if (event.type !== 'shot' || event.owner !== host.uid) continue;
      assert.equal(ticket, 0);
      assert.equal(tick, release);
      assert.equal(host.bout?.dislodged, true);
      const ball = s.enemies.find((e) => e.uid === event.uid);
      if (!ball) assert.fail('released without a live projectile');
      assert.equal(ball.owner, host.uid);
      projectile = ball.actor;
      assert.equal(!!ball.hard, level >= 36);
      ticket = ball.uid;
    }
  }
  assert.ok(ticket > 0);
  assert.deepEqual(returns, [[answer, host.uid, ticket, 'perfect']]);
  assert.equal(s.tally.hurts, 0);
  declined(level, seed, release);
  return projectile;
}

void test('level 8 frees and returns one tomato only after a physical counter', () => {
  const shot = counter(
    8,
    11,
    [279, 288, 297],
    [
      [529, 'L'],
      [592, 'R'],
    ],
    443,
    632,
  );
  assert.equal(shot, 'tomato');
});

void test('level 18 frees and returns one burnt soul only after a physical counter', () => {
  const shot = counter(
    18,
    820,
    [265],
    [
      [305, 'R'],
      [424, 'R'],
    ],
    339,
    456,
  );
  assert.equal(shot, 'burntSoul');
});

void test('level 36 frees and returns one dawn egg only after a physical counter', () => {
  assert.equal(counter(36, 11, [249], [], 320, 423), 'dawnEgg');
});

void test('level 37 frees and returns one beating heart only after a physical counter', () => {
  assert.equal(counter(37, 11, [345], [[284, 'R']], 435, 535), 'beatingHeart');
});
