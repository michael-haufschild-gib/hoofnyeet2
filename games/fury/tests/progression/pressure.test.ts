import test from 'node:test';
import assert from 'node:assert/strict';
import {
  challengeAt,
  composeWave,
  tinHatShare,
} from '../../src/sim/chart/compose';
import { REALMS } from '../../src/sim/content/realms';
import { draws } from '../../src/sim/draws';
import { stepContacts } from '../../src/sim/combat/contact';
import { resolveTap } from '../../src/sim/combat/kick';
import { startRampage, slay, excuse } from '../../src/sim/combat/slay';
import { createFury } from '../../src/sim/sim';
import { STEP, BLAST } from '../../src/sim/tuning';
import type { FuryState } from '../../src/sim/types/types';
import { stageWave } from '../combat/venue-run';
import { marchingSheep, playButtons } from '../combat/entrants';
import { playFury, standStill } from '../support/fury-bot';

function track() {
  const s = createFury({ seed: 33, perks: ['spikes', 'honey'] });
  s.phase = 'wave';
  s.grid.beat = 0.4;
  return s;
}

function at(s: FuryState, tick: number) {
  s.step = tick;
  s.time = tick * STEP;
  s.events.length = 0;
}

function connect(s: FuryState, n = 1) {
  for (let count = 0; count < n; count++) marchingSheep(s, s.time + 0.035, 1);
  resolveTap(s, 1);
}

function cross(s: FuryState) {
  const sheep = marchingSheep(s, s.time - 0.27, -1);
  s.events.length = 0;
  stepContacts(s);
  return sheep.uid;
}

void test('an earned Rampage protects the mare while idle but only the two seconds after contact mince the crowd', () => {
  const s = track();
  startRampage(s, 6);
  const hearts = s.pony.hearts;
  at(s, 12);
  const first = cross(s);
  assert.deepEqual(s.events, [{ type: 'bonk', uid: first, side: -1 }]);
  assert.equal(s.meter.until, 6);
  assert.equal(s.pony.hearts, hearts);
  assert.equal(s.meter.passenger, undefined);
  at(s, 18);
  connect(s, 4);
  assert.equal(s.tally.hits, 1);
  assert.equal(s.meter.until, 7);
  assert.equal(s.tally.kills, 4);
  at(s, 258);
  const last = cross(s);
  assert.equal(s.events.find((e) => e.type === 'kill')?.uid, last);
  at(s, 259);
  const late = cross(s);
  assert.deepEqual(s.events, [{ type: 'bonk', uid: late, side: -1 }]);
  assert.equal(s.tally.kills, 5);
  assert.equal(s.pony.hearts, hearts);
  assert.equal(s.meter.until, 7);
});

void test('a connected swing buys exactly one Honey Glaze second up to four, even through riders and automatic chain kills', () => {
  const s = track();
  startRampage(s, 9);
  for (let i = 1; i <= 6; i++) {
    at(s, i * 39);
    connect(s);
    const target = marchingSheep(s, s.time + 0.39, -1);
    target.riders = 5;
    slay(s, target, 'blast', 'good', 4);
    assert.equal(s.tally.hits, i);
    assert.equal(s.meter.until, 9 + Math.min(i, 4));
  }
  assert.equal(s.meter.stretch, 4);
});

void test('Spiked Shoes kick back locally on an empty swing and cover both halves after a real hit', () => {
  const blasts = (idle: boolean) => {
    const s = track();
    if (idle) resolveTap(s, 1);
    else connect(s);
    at(s, 101);
    cross(s);
    return s.events.flatMap((e) => (e.type === 'blast' ? [[e.x, e.r]] : []));
  };
  assert.deepEqual(blasts(true), [[-80, BLAST * 0.85]]);
  assert.deepEqual(blasts(false), [
    [-80, BLAST * 1.3],
    [80, BLAST * 1.3],
  ]);
});

function feast() {
  const seed = 1007;
  const { tally } = createFury({ seed }).checkpoint;
  return createFury({
    seed,
    tutorial: true,
    resume: {
      seed,
      stop: 29,
      tries: 0,
      tally,
      perks: [
        'pinball',
        'honey',
        'helmet',
        'pepper',
        'eyes',
        'spring',
        'lifering',
        'salvage',
        'dynamite',
        'fridge',
        'rocket',
        'udder',
        'defib',
        'spikes',
        'beans',
        'long',
        'sheepish',
        'molar',
        'cupid',
        'piano',
        'bees',
        'aftershock',
        'auditor',
        'frog',
        'vows',
        'carbon',
        'lucky',
        'blackhole',
        'honk',
        'ghostly',
        'coil',
        'flush',
        'teapot',
      ],
    },
  });
}

void test('the level 30 Spikes and Aftershock build still clears by aiming but cannot earn a free rematch victory', () => {
  const idle = feast();
  standStill(idle, 60);
  assert.equal(idle.tally.hits, 0);
  assert.equal(idle.phase, 'dead');
  const aimed = feast();
  playFury(aimed, (s) => s.phase === 'clear', 60);
  assert.equal(aimed.phase, 'clear');
  assert.ok(aimed.tally.hits > 10);
});

void test('alternating empty kicks break the chain but keep every Perfect in the Rage bar', () => {
  const s = track();
  at(s, 12);
  connect(s);
  const bank = s.meter.rage;
  assert.equal(s.tally.perfects, 1);
  assert.ok(bank > 0);
  for (let n = 0; n < 20; n++) {
    at(s, 36 + 24 * n);
    resolveTap(s, n % 2 === 0 ? -1 : 1);
    assert.equal(s.meter.rage, bank);
  }
  assert.equal(s.tally.combo, 0);
  assert.deepEqual(s.tape, []);
  assert.equal(s.tally.whiffs, 20);
  at(s, 560);
  connect(s);
  assert.equal(s.meter.rage, bank * 2);
});

void test('taking a hit ends the combo but leaves the earned Rage intact', () => {
  const s = track();
  at(s, 12);
  connect(s);
  const bank = s.meter.rage;
  const hearts = s.pony.hearts;
  at(s, 84);
  cross(s);
  assert.equal(s.pony.hearts, hearts - 1);
  assert.equal(s.tally.combo, 0);
  assert.equal(s.meter.rage, bank);
});

void test('a plain good hit pays the combo counter without filling Rage on its own', () => {
  const s = track();
  at(s, 20);
  marchingSheep(s, s.time + 0.135, 1);
  resolveTap(s, 1);
  assert.equal(s.pony.lastKick.grade, 'good');
  assert.equal(s.tally.combo, 1);
  assert.equal(s.meter.rage, 0);
});

void test('Wedding Crasher preserves unfinished Rage through the opening without sheltering an idle mare', () => {
  const s = createFury({ seed: 11, perks: ['vows'] });
  s.meter.rage = 0.83;
  standStill(s, 1.5);
  assert.equal(s.meter.until, 0);
  assert.equal(s.meter.rage, 0.83);
  standStill(s, 7.5);
  assert.equal(s.meter.until, 0);
  assert.equal(s.meter.rage, 0.83);
  assert.ok(s.tally.hurts > 0);
});

void test('a third Perfect this level pays Wedding Crasher once across a whiff, a cleave and a new wave', () => {
  const base = createFury({ seed: 11, perks: ['vows'] });
  base.checkpoint.tally.perfects = 72;
  base.checkpoint.tally.hits = 83;
  const s = createFury({ seed: 11, resume: base.checkpoint });
  const plain = createFury({
    seed: 11,
    resume: { ...base.checkpoint, perks: [] },
  });
  for (const state of [s, plain]) {
    state.phase = 'wave';
    at(state, 20);
    connect(state);
    at(state, 70);
    resolveTap(state, -1);
    at(state, 185);
    connect(state);
    state.wave += 1;
  }
  assert.equal(s.tally.perfects, 74);
  assert.equal(s.meter.rage, plain.meter.rage);
  for (const state of [s, plain]) {
    at(state, 235);
    connect(state, 3);
  }
  assert.equal(s.tally.perfects, 75);
  assert.equal(Math.round(1000 * (s.meter.rage - plain.meter.rage)), 100);
  assert.deepEqual(
    s.events.filter((e) => e.type === 'proc'),
    [{ type: 'proc', perk: 'vows' }],
  );
  at(s, 300);
  connect(s);
  assert.equal(s.tally.perfects, 76);
  assert.deepEqual(
    s.events.filter((e) => e.type === 'proc'),
    [],
  );
});
void test('a Farm Perfect banks 2.415 percent and the next missed kick leaves the entire deposit alone', () => {
  const s = track();
  at(s, 12);
  connect(s);
  assert.equal(s.tally.perfects, 1);
  assert.equal(Math.round(s.meter.rage * 1_000_000), 24150);
  at(s, 37);
  resolveTap(s, -1);
  assert.equal(s.tally.whiffs, 1);
  assert.equal(Math.round(s.meter.rage * 1_000_000), 24150);
});

void test('one Perfect earns progressively less Rage through level 20 and keeps the touring rate thereafter', () => {
  const deposit = (level: number) => {
    const s = track();
    s.stop = level - 1;
    at(s, 12);
    connect(s);
    return Math.round(s.meter.rage * 1_000_000);
  };
  assert.deepEqual(
    [1, 2, 5, 10, 15, 19, 20, 21, 30, 100].map(deposit),
    [24150, 12250, 5110, 2730, 1937, 1603, 1540, 1533, 1493, 1428],
  );
});

void test('a level thirty two-body line drive banks the Perfect and the first passenger at the slower rate', () => {
  const s = track();
  s.stop = 29;
  at(s, 12);
  connect(s);
  slay(s, marchingSheep(s, 0.8, 1), 'drive', 'perfect', 2);
  assert.equal(s.tally.kills, 2);
  assert.equal(Math.round(s.meter.rage * 1_000_000), 7467);
});

void test('third tour helmets enlist faster through level 30 and pressure rises by two bars before overtime', () => {
  assert.equal(tinHatShare(92), 0.375);
  assert.equal(tinHatShare(104), 0.63);
  assert.equal(tinHatShare(112), 0.8);
  assert.equal(tinHatShare(140), 0.8);
  const bars = (level: number) => challengeAt(level, 0.5).bars;
  assert.deepEqual(
    [92, 100, 104, 112, 120, 124, 136, 140].map(bars),
    [6, 6, 7, 7, 7, 8, 8, 6],
  );
});

void test('the late piggybank break gets both bars back while an explicit boss escort stays three bars', () => {
  const farm = REALMS[0];
  if (!farm) throw new Error('No farm');
  const wave = (bars?: number) =>
    composeWave(
      farm,
      113,
      draws(311, 'fury:wave', 113),
      { beat: 0.5, zero: 0 },
      0,
      { bonus: true, bars },
    );
  const earned = wave();
  assert.deepEqual(earned, wave(9));
  assert.equal(earned.filter((n) => n.kind === 'pinata').length, 1);
  assert.ok(earned.some((n) => n.at >= 16 && n.kind !== 'pinata'));
  assert.ok(wave(3).every((n) => n.at < 6));
});

void test('a stolen target excuses one stray swing on tour three and preserves every swing during hurt recovery', () => {
  for (const mode of ['second', 'third', 'recovering']) {
    const s = stageWave(mode === 'second' ? 24 : 30);
    marchingSheep(s, 3, -1);
    const victim = marchingSheep(s, 0.1, 1);
    excuse(s, victim);
    s.enemies.pop();
    if (mode === 'recovering') s.pony.invuln = 1;
    const tap = () => playButtons(s, 'R').find((e) => e.type === 'kick')?.grade;
    assert.equal(tap(), 'good');
    while (s.step < 14) playButtons(s);
    assert.equal(tap(), mode === 'third' ? 'whiff' : 'good');
    assert.equal(s.tally.whiffs, Number(mode === 'third'));
  }
});

void test('one lost heart takes longer to mend on tour three while hoofwork and Tailwind still cut the wait', () => {
  for (const [level, seconds, bonus] of [
    [24, 22, 1.25],
    [25, 22, 1.25],
    [27, 34, 2.5],
    [28, 40, 3.125],
    [30, 52, 1.25],
    [31, 58, 0],
    [36, 58, 0],
  ] as const) {
    const s = stageWave(level);
    s.mods.mend = 0.5;
    marchingSheep(s, 5, 1);
    marchingSheep(s, 0.1, -1);
    const hit = playButtons(s);
    while (!s.tally.hurts && s.step < 120) hit.push(...playButtons(s));
    assert.equal(hit.find((e) => e.type === 'hurt')?.side, -1);
    const hurt = s.time;
    assert.equal(s.pony.mendAt, hurt + seconds * 0.5);
    assert.equal(s.pony.invuln, hurt + 1.2);
    marchingSheep(s, s.time + STEP, -1);
    const foot = playButtons(s, 'L');
    assert.equal(foot.find((e) => e.type === 'kick')?.grade, 'perfect');
    assert.equal(
      s.pony.mendAt,
      hurt + seconds * 0.5 - (3 * s.grid.beat + bonus),
    );
  }
});
