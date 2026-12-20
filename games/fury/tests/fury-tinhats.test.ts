import assert from 'node:assert/strict';
import test from 'node:test';
import { braceHits, tinGuard } from '../src/sim/combat/carry';
import { explode } from '../src/sim/combat/blast';
import { composeWave } from '../src/sim/chart/compose';
import { draws } from '../src/sim/draws';
import { random } from '../../../packages/core/src/index';
import type { MutatorId } from '../src/sim/gear/mutators';
import { twistChart } from '../src/sim/gear/twist';
import { stepMissiles } from '../src/sim/combat/missiles';
import { REALMS } from '../src/sim/content/realms';
import { createFury } from '../src/sim/sim';
import type { Cause, Enemy, FuryState } from '../src/sim/types/types';
import { marchingSheep, playButtons } from './combat/entrants';
import { bossBout } from './combat/late-cast';
import { stageWave } from './combat/venue-run';
import { KICK_LOCK, STEP } from '../src/sim/tuning';
import { specialCharge } from '../src/sim/combat/charge';
import { playFury } from './support/fury-bot';

/** A run in the first tin-hat world with one tin-hatted grunt on stage. */
function tinned(): { s: FuryState; grunt: Enemy } {
  const tally = createFury({ seed: 9 }).tally;
  const resume = { seed: 9, stop: 13, tries: 0, perks: [], tally };
  const s = createFury({ seed: 9, resume });
  const marching = (e: Enemy) => e.kind === 'grunt' && e.path.type === 'march';
  playFury(s, (state) => state.enemies.some(marching), 60);
  const grunt = s.enemies.find(marching);
  if (!grunt) assert.fail('no marching grunt reached the stage');
  grunt.hard = true;
  return { s, grunt };
}

/** Throws a body from `gap` short of the grunt to well past it. */
function bowlAt(s: FuryState, grunt: Enemy, gap: number, cause?: Cause) {
  s.missiles.push({
    uid: 9999,
    kind: 'drive',
    side: grunt.side,
    d: grunt.d - gap,
    end: grunt.d + 300,
    pierce: 5,
    chain: 1,
    big: false,
    bounced: true,
    actor: 'sheep',
    ...(cause ? { cause } : {}),
  });
  stepMissiles(s);
  s.missiles.length = 0;
}

void test('nobody who is cloaked or shrunk is ever given a tin hat as well', () => {
  const muts: MutatorId[] = ['tiny', 'ghosts', 'dark', 'twins', 'giants'];
  const grid = { beat: 0.5, zero: 0 };
  let hats = 0;
  for (const realm of REALMS) {
    for (const seed of [1, 2, 3]) {
      const shape = { tierCap: 8, bars: 6 };
      const wave = composeWave(
        realm,
        140,
        draws(seed, 'fury:wave', 140),
        grid,
        0,
        shape,
      );
      const notes = twistChart(wave, muts, grid.beat, random(seed));
      hats += notes.filter((note) => note.hard).length;
      for (const note of notes) {
        const sneaky = note.cloak || note.size < 1;
        assert.equal(note.hard && sneaky, false, realm.id + ' seed ' + seed);
      }
    }
  }
  assert.ok(hats > 100, 'only ' + hats + ' tin hats were handed out');
});

void test('a kicked body bounces off a tin hat but a jackhammer goes straight through it', () => {
  const { s, grunt } = tinned();
  s.events.length = 0;
  bowlAt(s, grunt, 2);
  assert.equal(s.enemies.includes(grunt), true);
  assert.equal(grunt.hp, grunt.maxHp);
  assert.deepEqual(s.events, [{ type: 'clang', uid: grunt.uid }]);
  bowlAt(s, grunt, 2, 'trick');
  assert.equal(s.enemies.includes(grunt), false);
});

void test('a scissor kick is hoofwork: its blast kills a tin hat that a bomb only annoys', () => {
  const { s, grunt } = tinned();
  explode(s, grunt.side, grunt.d, 150);
  assert.equal(s.enemies.includes(grunt), true);
  explode(s, grunt.side, grunt.d, 150, true, 'trick');
  assert.equal(s.enemies.includes(grunt), false);
});

void test('a body thrown outwards meets an attacker that ran inwards past it in the same step', () => {
  for (const riders of [0, 2]) {
    const { s, grunt } = tinned();
    s.events.length = 0;
    grunt.hard = false;
    if (riders) grunt.riders = riders;
    else delete grunt.riders;
    const kills = s.tally.kills;
    bowlAt(s, grunt, -1);
    assert.equal(s.enemies.includes(grunt), false);
    assert.equal(s.tally.kills, kills + 1 + riders);
    assert.deepEqual(
      s.events.filter((e) => e.type === 'kill').map((e) => e.uid),
      [grunt.uid],
    );
    assert.deepEqual(
      s.events.filter((e) => e.type === 'scatter').map((e) => [e.uid, e.count]),
      riders ? [[grunt.uid, riders]] : [],
    );
  }
});

function missed(level: number, ticks: number) {
  const s = stageWave(level);
  const tin = marchingSheep(s, 0.32, 1);
  tin.hard = true;
  const swing = playButtons(s, 'R');
  assert.equal(swing.find((e) => e.type === 'kick')?.grade, 'whiff');
  while (s.step < ticks) playButtons(s);
  return { s, tin };
}

void test('hats arriving after a miss brace progressively from levels 25 to 29 then give the hoof a shorter recovery in overtime', () => {
  for (const [level, delay, blocks] of [
    [24, 38, false],
    [25, 38, true],
    [25, 39, false],
    [26, 42, true],
    [26, 43, false],
    [27, 46, true],
    [27, 47, false],
    [28, 50, true],
    [28, 51, false],
    [29, 53, true],
    [29, 54, false],
    [36, 53, true],
    [36, 54, false],
    [37, 41, true],
    [37, 42, false],
  ] as const) {
    const s = stageWave(level);
    marchingSheep(s, 1, -1);
    playButtons(s, 'R');
    playButtons(s);
    const tin = marchingSheep(s, 0.32, 1);
    tin.hard = true;
    while (s.step < delay) playButtons(s);
    const price = level < 30 ? 15 : 20;
    s.tally.hits = price - 1;
    s.meter.rage = 0.47;
    const out = playButtons(s, 'R');
    assert.equal(s.step, 1 + delay);
    assert.equal(s.enemies.includes(tin), blocks);
    assert.deepEqual(
      out.filter((e) => e.type === 'clang'),
      blocks ? [{ type: 'clang', uid: tin.uid, side: 1 }] : [],
    );
    assert.equal(s.tally.whiffs, 1);
    assert.equal(s.pony.locks[1], s.time + KICK_LOCK);
    assert.equal(specialCharge(s), blocks ? price - 1 : price);
    assert.equal(
      out.some((e) => e.type === 'hit'),
      !blocks,
    );
    if (blocks) {
      assert.equal(s.tally.combo, 0);
      assert.equal(s.meter.rage, 0.47);
      assert.equal(s.meter.meter, 0);
    }
  }
});

void test('a tin deflection leaves the other hoof free and a queued tap lands without stretching either lock', () => {
  const { s, tin } = missed(30, 27);
  const free = marchingSheep(s, s.time + STEP, -1);
  free.hard = true;
  const chord = playButtons(s, 'R', 'L');
  assert.deepEqual(
    chord.filter((e) => e.type === 'kick').map((e) => e.side),
    [1, -1],
  );
  assert.deepEqual(
    chord.filter((e) => e.type === 'kill').map((e) => e.uid),
    [free.uid],
  );
  assert.equal(s.tally.hits, 1);
  assert.equal(s.enemies.includes(tin), true);
  const next = s.step + Math.ceil(KICK_LOCK / STEP);
  playButtons(s, 'R');
  assert.equal(s.pony.queued[1]?.bided, false);
  while (s.step < next - 1) playButtons(s);
  const buffered = playButtons(s);
  assert.equal(buffered.find((e) => e.type === 'kill')?.uid, tin.uid);
  assert.equal(
    buffered.some((e) => e.type === 'clang'),
    false,
  );
  assert.equal(s.pony.queued[1], null);
  assert.equal(s.pony.locks[1], s.time + KICK_LOCK);
  assert.equal(s.tally.hits, 2);
  assert.equal(s.tally.whiffs, 1);
});

void test('only a marked fighter can deflect a rush and paid protection still covers the collision', () => {
  for (const mode of ['soft', 'special', 'rampage', 'guard', 'armed']) {
    const { s, tin } = missed(30, 39);
    if (mode === 'soft') tin.hard = false;
    if (mode === 'special' || mode === 'guard') s.tally.hits = 20;
    if (mode === 'special')
      s.meter.special = {
        id: 'dung',
        atHit: 20,
        startTick: s.step,
        caught: [],
      };
    if (mode === 'rampage') s.meter.until = s.time + 1;
    if (mode === 'armed') s.meter.armed = true;
    if (mode === 'guard')
      s.meter.guard = { atHit: 20, untilTick: s.step + 120 };
    const out = playButtons(s, 'R');
    if (mode === 'guard') {
      assert.equal(out.find((e) => e.type === 'clang')?.uid, tin.uid);
      while (s.step < 77) out.push(...playButtons(s));
      assert.equal(
        out.some((e) => e.type === 'bonk'),
        false,
      );
      out.push(...playButtons(s));
      assert.equal(out.find((e) => e.type === 'bonk')?.guarded, 'saved');
    } else {
      assert.equal(
        out.some((e) => e.type === 'clang'),
        false,
        mode,
      );
      assert.equal(out.find((e) => e.type === 'kill')?.uid, tin.uid, mode);
    }
    assert.equal(s.tally.hurts, 0);
  }
});

void test('a boss escort deflects the rushed hoof while its headliner still accepts a counter', () => {
  const { s, host } = bossBout(29);
  const escort = marchingSheep(s, s.time + 0.24, 1);
  escort.hard = true;
  playButtons(s, 'R');
  const start = s.step;
  while (s.step < start + 25) playButtons(s);
  assert.equal(
    playButtons(s, 'R').find((e) => e.type === 'clang')?.uid,
    escort.uid,
  );
  host.hard = true;
  assert.equal(tinGuard(s, host), null);
  assert.equal(tinGuard(s, escort), 'open');
});

void test('a simultaneous SPECIAL still clears a braced wave target in either input order', () => {
  for (const keys of [
    ['S', 'R'],
    ['R', 'S'],
  ] as const) {
    const { s: wave, tin } = missed(30, 39);
    wave.tally.hits = 20;
    wave.tally.drawnSpecial = 'quake';
    const out = playButtons(wave, ...keys);
    assert.equal(out.find((e) => e.type === 'clang')?.uid, tin.uid);
    assert.equal(out.find((e) => e.type === 'kill')?.cause, 'special');
    assert.equal(wave.tally.hits, 20);
    assert.deepEqual(wave.tally.lastSpecial, { atHit: 20, uses: 1 });
  }
});

void test('during mercy a braced helmet on the beat leaves the first free kick to its escort', () => {
  for (const mode of ['live', 'mercy', 'clean', 'vip']) {
    const { s, tin } = missed(30, 39);
    if (mode !== 'live') s.pony.invuln = s.time + 0.5;
    if (mode === 'clean') delete s.pony.scuffedUntil;
    const escort = marchingSheep(s, s.time + 0.13, 1);
    if (mode === 'vip') escort.kind = 'vip';
    const swing = playButtons(s, 'R');
    if (mode === 'live' || mode === 'vip') {
      assert.equal(swing.find((e) => e.type === 'clang')?.uid, tin.uid);
      assert.equal(s.tally.hits, 0);
    } else {
      assert.equal(
        swing.find((e) => e.type === 'kill')?.uid,
        mode === 'mercy' ? escort.uid : tin.uid,
      );
      assert.equal(s.tally.hits, 1);
    }
  }
});

void test('a witnessed miss arms a helmet once from level 25 and the next kick sends it flying', () => {
  for (const level of [25, 30, 36, 37]) {
    const { s, tin } = missed(level, 55);
    const until = s.pony.scuffedUntil?.[1];
    const ring = playButtons(s, 'R');
    assert.equal(ring.find((e) => e.type === 'clang')?.uid, tin.uid);
    assert.equal(s.pony.scuffedUntil?.[1], until);
    assert.equal(tinGuard(s, tin), 'open');
    while (s.step < 66) playButtons(s);
    assert.equal(
      playButtons(s, 'R').find((e) => e.type === 'kill')?.uid,
      tin.uid,
    );
    assert.equal(s.tally.hurts, 0);
  }
});

void test('a first retry shortens the brace and a second still leaves a ringing hoof ready to reply', () => {
  for (const tries of [0, 1, 2]) {
    const { s, tin } = missed(30, 27);
    s.checkpoint.tries = tries;
    assert.equal(tinGuard(s, tin), 'braced');
    const before = s.pony.scuffedUntil?.[1];
    if (tries === 2) {
      const clang = playButtons(s, 'R').find((e) => e.type === 'clang');
      assert.equal(clang?.uid, tin.uid);
      assert.equal(s.pony.scuffedUntil?.[1], before);
    }
    while (s.step < 48) playButtons(s);
    const swing = playButtons(s, 'R');
    assert.equal(
      swing.some((e) => e.type === 'kill'),
      tries > 0,
    );
    assert.equal(s.pony.locks[1], s.time + KICK_LOCK);
  }
});

void test('on Again after level 100 a helmet still reacts to a missed kick and takes a full three taps', () => {
  for (const level of [100, 101, 129, 200]) {
    for (const attempt of [1, 4, 8]) {
      const { s, tin } = missed(level, 48);
      s.checkpoint.tries = attempt;
      assert.equal(tinGuard(s, tin), level === 100 ? 'open' : 'braced');
      assert.equal(braceHits(s, tin), level === 100 && attempt >= 4 ? 2 : 3);
      const ring = playButtons(s, 'R');
      assert.equal(
        ring.some((e) => e.type === 'clang' && e.uid === tin.uid),
        level > 100,
      );
    }
  }
});
