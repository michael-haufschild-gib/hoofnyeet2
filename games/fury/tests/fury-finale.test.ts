import assert from 'node:assert/strict';
import test from 'node:test';
import { explode, wound } from '../src/sim/combat/blast';
import {
  challengeAt,
  composeWave,
  tinHatShare,
} from '../src/sim/chart/compose';
import { awardFeats, FEATS, featsNamed } from '../src/sim/gear/feats';
import { mutatorsAt } from '../src/sim/gear/mutators';
import {
  bestGrade,
  gradeId,
  SOUVENIRS,
  souvenirsIn,
  stampId,
} from '../src/sim/gear/tour';
import { GUESTS, guestShare, TOURISTS } from '../src/sim/gear/tourists';
import {
  bossAt,
  overtime,
  pityCap,
  plusOneAt,
  realmAt,
  REALMS,
  standardRoute,
  sunStop,
} from '../src/sim/content/realms';
import { ACTORS } from '../src/sim/content/roster';
import { defaultFurySave, parseFurySave } from '../src/save/save';
import { draws } from '../src/sim/draws';
import { pityFor, sturdiness } from '../src/sim/fresh';
import { createFury, furyLevel, stepFury } from '../src/sim/sim';
import { NEVER } from '../src/sim/tuning';
import type { FuryState } from '../src/sim/types/types';
import { playFury } from './support/fury-bot';

function runAt(stop: number, feats: string[] = []): FuryState {
  const tally = createFury({ seed: 9 }).tally;
  const resume = { seed: 9, stop, tries: 0, perks: [], tally };
  return createFury({ seed: 9, resume, feats });
}

void test('the sun is the boss of the last level of every lap', () => {
  const route = standardRoute();
  assert.equal(route.length, 24);
  assert.equal(sunStop(route, 10), false);
  assert.equal(sunStop(route, 11), true);
  assert.equal(sunStop(route, 23), true);
  assert.equal(bossAt(route, 11).actor, 'sun');
  assert.equal(bossAt(route, 23).actor, 'blueSun');
  assert.equal(bossAt(route, 35).actor, 'brenda');
  assert.notEqual(bossAt(route, 12).actor, 'sun');
});

void test('the level after a dead sun is played in the dark', () => {
  for (const seed of [1, 2, 3, 4, 5]) {
    assert.ok(mutatorsAt(seed, 12).includes('dark'), 'seed ' + seed);
    assert.ok(mutatorsAt(seed, 24).includes('dark'), 'seed ' + seed);
    assert.equal(mutatorsAt(seed, 0).length, 0);
  }
});

void test('a clean player can yeet the sun, and it goes on the rap sheet', () => {
  const s = runAt(11);
  playFury(s, (state) => state.phase === 'clear', 90);
  assert.equal(s.phase, 'clear');
  assert.equal(s.stop, 11);
  assert.ok(s.feats.includes('sunset'));
  assert.ok(s.news.includes('sunset'));
  assert.ok(s.feats.includes('paste'));
});

void test('the sun throws its own children, and they are small', () => {
  const s = runAt(11);
  const sizes: number[] = [];
  playFury(
    s,
    (state) => {
      for (const e of state.enemies)
        if (e.kind === 'shot' && e.actor === 'sun') sizes.push(e.size);
      return sizes.length > 0 || state.phase === 'clear';
    },
    90,
  );
  assert.equal(sizes[0], 0.3);
});

void test('nothing on the rap sheet is awarded twice', () => {
  const s = runAt(2, ['paste']);
  s.tally.bosses = 3;
  s.tally.bestCombo = 60;
  awardFeats(s, false);
  awardFeats(s, false);
  assert.deepEqual(s.news, ['fifty']);
  assert.deepEqual(s.feats, ['paste', 'fifty']);
});

void test('feat ids are unique and every one can be looked up', () => {
  const ids = FEATS.map((feat) => feat.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(featsNamed(ids).length, FEATS.length);
  assert.equal(featsNamed(['nonsense']).length, 0);
});

void test('a save keeps its rap sheet and survives one that is missing', () => {
  assert.deepEqual(defaultFurySave().feats, []);
  assert.deepEqual(parseFurySave('{"best":5}').feats, []);
  const text = JSON.stringify({ feats: ['paste', 'paste', 7, 'fifty'] });
  assert.deepEqual(parseFurySave(text).feats, ['paste', 'fifty']);
});

void test('every world has three tourists of its own and one souvenir', () => {
  const all = Object.values(GUESTS).flat();
  assert.equal(all.length, 72);
  assert.equal(new Set(all).size, Object.keys(TOURISTS).length);
  for (const id of all) assert.ok(ACTORS[id].name.length > 5, id);
  const gifts = Object.values(SOUVENIRS);
  assert.equal(new Set(gifts).size, REALMS.length);
});

void test('tourists stay away from the first worlds and flood the second lap', () => {
  const grid = { beat: 0.5, zero: 0 };
  const guests = new Set<string>(Object.keys(TOURISTS));
  const share = (level: number) => {
    let seen = 0;
    let total = 0;
    for (const realm of REALMS)
      for (let seed = 1; seed <= 12; seed += 1)
        for (const note of composeWave(
          realm,
          level,
          draws(seed, 'fury:wave', level),
          grid,
          0,
        )) {
          total += 1;
          if (guests.has(note.actor)) seen += 1;
        }
    return seen / total;
  };
  assert.equal(guestShare(11), 0);
  assert.equal(share(6), 0);
  assert.ok(share(20) > 0.03 && share(20) < 0.2, String(share(20)));
  assert.ok(share(46) > 0.2, String(share(46)));
});

void test("clearing a level brings home that world's souvenir, once", () => {
  const s = runAt(0);
  awardFeats(s, true);
  awardFeats(s, true);
  assert.deepEqual(souvenirsIn(s.feats), ['farm']);
  assert.equal(s.news.filter((id) => id === stampId('farm')).length, 1);
  assert.ok(!s.feats.includes('tourist'));
  for (const realm of REALMS.slice(1, 12)) s.feats.push(stampId(realm.id));
  awardFeats(s, false);
  assert.ok(s.feats.includes('tourist'));
  assert.equal(s.feats.includes('wake'), false);
  for (const realm of REALMS.slice(12)) s.feats.push(stampId(realm.id));
  awardFeats(s, false);
  assert.equal(s.feats.includes('wake'), true);
});

void test("from the ninth level the last world's boss comes back, but never beside the sun", () => {
  const route = standardRoute();
  for (let stop = 0; stop < 8; stop += 1)
    assert.equal(plusOneAt(route, stop), null, 'stop ' + stop);
  assert.equal(plusOneAt(route, 8)?.actor, realmAt(route, 7).boss);
  assert.equal(plusOneAt(route, 11), null);
  assert.equal(plusOneAt(route, 12)?.actor, realmAt(route, 11).boss);
});

void test('two bosses share one boss worth of health and both must die to clear the level', () => {
  const single = runAt(7);
  playFury(single, (state) => state.phase === 'boss', 40000);
  const alone = single.enemies.filter((e) => e.kind === 'boss');
  assert.equal(alone.length, 1);
  const s = runAt(8);
  playFury(s, (state) => state.phase === 'boss', 40000);
  const pair = s.enemies.filter((e) => e.kind === 'boss');
  assert.equal(pair.length, 2);
  const [host, guest] = pair;
  assert.equal(host?.actor, realmAt(s.route, 8).boss);
  assert.equal(guest?.actor, realmAt(s.route, 7).boss);
  assert.notEqual(host?.side, guest?.side);
  const total = (host?.maxHp ?? 0) + (guest?.maxHp ?? 0);
  assert.ok(total <= (alone[0]?.maxHp ?? 0) + 2, 'health ' + total);
  let early = false;
  playFury(
    s,
    (state) => {
      const alive = state.enemies.some((e) => e.kind === 'boss');
      early ||= alive && state.phase !== 'boss';
      return state.phase === 'clear';
    },
    60000,
  );
  assert.equal(early, false);
  assert.equal(s.tally.bosses, 2);
});

void test('clearing a world files its rank, the passport keeps the best, and twelve S ranks make a dean', () => {
  const s = runAt(2);
  const realm = realmAt(s.route, 2).id;
  s.rank = 'B';
  awardFeats(s, true);
  assert.equal(bestGrade(s.feats, realm), 'B');
  s.rank = 'S';
  awardFeats(s, true);
  s.rank = 'C';
  awardFeats(s, true);
  assert.equal(bestGrade(s.feats, realm), 'S');
  assert.equal(bestGrade(s.feats, realmAt(s.route, 3).id), null);
  assert.equal(s.news.includes(gradeId(realm, 'S')), false);
  assert.equal(s.feats.includes('dean'), false);
  for (const world of REALMS.slice(0, 12)) s.feats.push(gradeId(world.id, 'S'));
  awardFeats(s, false);
  assert.equal(s.feats.includes('dean'), true);
  assert.equal(s.feats.includes('honours'), false);
  for (const world of REALMS.slice(12)) s.feats.push(gradeId(world.id, 'S'));
  awardFeats(s, false);
  assert.equal(s.feats.includes('honours'), true);
});

void test('the second tour awards twelve independent stamps and grades without filling the first tour by accident', () => {
  const s = runAt(12);
  for (let stop = 12; stop < 24; stop++) {
    s.stop = stop;
    s.rank = 'A';
    awardFeats(s, true);
    const first = realmAt(s.route, stop - 12);
    const wake = realmAt(s.route, stop);
    assert.notEqual(first.id, wake.id);
    assert.notDeepEqual(first.cast.grunt, wake.cast.grunt);
    assert.equal(bestGrade(s.feats, first.id), null);
    assert.equal(bestGrade(s.feats, wake.id), 'A');
  }
  assert.deepEqual(souvenirsIn(s.feats), standardRoute().slice(12));
  assert.equal(s.feats.includes('tourist'), false);
  assert.equal(s.feats.includes('wake'), false);
});

void test('tin hats turn up one world after the dark one and then never stop multiplying', () => {
  assert.equal(tinHatShare(47), 0);
  assert.ok(tinHatShare(48) >= 0.1);
  assert.ok(tinHatShare(92) > tinHatShare(48) + 0.2);
  assert.equal(tinHatShare(900), 0.85);
  const grid = { beat: 0.5, zero: 0 };
  const [farm] = REALMS;
  if (farm === undefined) throw new Error('REALMS is empty');
  const early = composeWave(farm, 40, draws(3, 'fury:wave', 40), grid, 0, {
    tierCap: 8,
    bars: 4,
  });
  assert.equal(early.filter((note) => note.hard).length, 0);
  const late = composeWave(farm, 140, draws(3, 'fury:wave', 140), grid, 0, {
    tierCap: 8,
    bars: 4,
  });
  const share = late.filter((note) => note.hard).length / late.length;
  assert.ok(share > 0.4 && share < 0.95, 'share ' + share);
  assert.ok(late.every((note) => !note.hard || note.kind !== 'vip'));
});

void test('a tin hat shrugs off a blast and a machine, but a rampage and a kick still kill it', () => {
  const s = runAt(13);
  playFury(s, (state) => state.enemies.some((e) => e.kind === 'grunt'), 60);
  const grunt = s.enemies.find((e) => e.kind === 'grunt');
  if (!grunt) assert.fail('no grunt reached the stage');
  grunt.hard = true;
  explode(s, grunt.side, grunt.d, 400);
  assert.equal(s.enemies.includes(grunt), true);
  assert.equal(wound(s, grunt, 9, 'gadget', 'good'), false);
  assert.equal(wound(s, grunt, 9, 'gas', 'good'), false);
  assert.equal(grunt.hp, grunt.maxHp);
  assert.equal(wound(s, grunt, 9, 'kick', 'perfect'), true);
  assert.equal(s.enemies.includes(grunt), false);
});

void test('level 25 matches the old level 15 for both waves and the boss escort after three unchanged lessons', () => {
  const s = runAt(0);
  const pace = (stop: number, wave: number) => {
    s.stop = stop;
    s.wave = wave;
    return challengeAt(furyLevel(s), 0.5).speed;
  };
  for (let wave = 0; wave <= 2; wave++) {
    assert.equal(pace(2, wave), 170 + (4 + wave) * 7);
    const old = 400 * (1 + (52 + wave - 24) * 0.014);
    assert.equal(pace(24, wave), old);
    assert.ok(pace(14, wave) < old);
    for (let stop = 3; stop <= 25; stop++)
      assert.ok(pace(stop, wave) > pace(stop - 1, wave));
  }
});

void test('level 25 applies the old level 15 ceilings to each role without slowing the score', () => {
  const grid = { beat: 0.5, zero: 0 };
  const realm = realmAt(standardRoute(), 24);
  const notes = (level: number) =>
    composeWave(realm, level, () => 0.5, grid, 0);
  const chart = notes(92);
  assert.deepEqual(challengeAt(92, 0.5), { tier: 8, bars: 6, speed: 556.8 });
  const runner = chart.find((note) => note.kind === 'runner');
  const grunt = chart.find((note) => note.kind === 'grunt');
  if (!runner || !grunt) assert.fail('Missing runner or grunt');
  assert.equal(runner.v, 450 * 1.392);
  assert.equal(grunt.v, 360 * 1.392);
});

void test('attackers hold at twice their marching pace for the third sun', () => {
  const beat = 0.5;
  assert.ok(challengeAt(60, beat).speed < challengeAt(96, beat).speed);
  assert.ok(challengeAt(100, beat).speed < challengeAt(136, beat).speed);
  assert.equal(challengeAt(136, beat).speed, 800);
  assert.equal(challengeAt(140, beat).speed, 800);
});

void test('after the third sun nothing heals, pity runs short, a hit is docked and the pace creeps on', () => {
  const route = standardRoute();
  assert.equal(overtime(route, 35), false);
  assert.equal(overtime(route, 36), true);
  const late = runAt(36);
  awardFeats(late, false);
  assert.equal(late.feats.includes('overtime'), true);
  assert.equal(late.pony.hearts, runAt(35).pony.hearts - 1);
  assert.equal(sturdiness([], true), 2);
  assert.equal(sturdiness(['udder'], true), 3);
  assert.equal(pityFor(6), 3);
  assert.deepEqual(
    [35, 36, 47, 48].map((stop) => pityCap(route, stop)),
    [3, 1, 1, 0],
  );
  assert.equal(pityFor(6, 1), 1);
  assert.equal(pityFor(6, 0), 0);
  const hurtAt = (stop: number) => {
    const s = runAt(stop);
    for (let i = 0; i < 9000 && s.tally.hurts === 0; i += 1) stepFury(s);
    return s.pony.mendAt;
  };
  assert.equal(Number.isFinite(hurtAt(35)), true);
  assert.equal(hurtAt(36), NEVER);
  assert.ok(challengeAt(200, 0.5).speed > challengeAt(140, 0.5).speed);
});

void test('in overtime a hurt pony has the same hearts 20 s later, where on level two the hit has worn off by then', () => {
  const heartsAfterHurt = (stop: number) => {
    const s = runAt(stop);
    for (let i = 0; i < 9000 && s.tally.hurts === 0; i += 1) stepFury(s);
    assert.equal(s.tally.hurts, 1, 'stop ' + stop);
    const hurt = s.pony.hearts;
    s.pony.invuln = NEVER;
    const until = s.time + 20;
    while (s.time < until) stepFury(s);
    return { hurt, later: s.pony.hearts };
  };
  const late = heartsAfterHurt(36);
  assert.equal(late.hurt, 1);
  assert.equal(late.later, 1);
  const early = heartsAfterHurt(1);
  assert.equal(early.later, early.hurt + 1);
});
