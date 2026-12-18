import assert from 'node:assert/strict';
import test from 'node:test';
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
