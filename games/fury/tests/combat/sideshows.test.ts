import assert from 'node:assert/strict';
import test from 'node:test';
import { entryTime } from '../../src/sim/chart/compose';
import { type FuryAction, furySim } from '../../src/sim/def';
import { createFury } from '../../src/sim/sim';
import { STEP } from '../../src/sim/tuning';
import type {
  Enemy,
  FuryEvent,
  FuryState,
  Side,
} from '../../src/sim/types/types';
import { marchingSheep } from './entrants';

function advance(s: FuryState, ...actions: FuryAction[]) {
  const out: FuryEvent[] = [];
  furySim.step(s, actions, out);
  return out;
}

function chart(seed: number, stop: number, elapsed = 0) {
  const resume = { ...createFury({ seed }).checkpoint, stop };
  const s = createFury({ seed, resume });
  s.phase = 'lull';
  s.levelStep = elapsed;
  s.step = elapsed;
  s.grid.zero += elapsed * STEP;
  s.since = elapsed * STEP - 1;
  s.wave = 1;
  advance(s);
  const prizes = s.chart.filter((n) => n.kind === 'pinata');
  prizes.sort((a, b) => a.at - b.at);
  return { s, prizes };
}

void test('every even level keeps the bank interval even when the prior bar could start a long phrase', () => {
  for (let stop = 1; stop <= 47; stop += 2) {
    for (let seed = 0; seed < 48; seed++) {
      const { prizes, s } = chart(seed, stop);
      assert.equal(prizes[0]?.actor, 'piggy', 'stop ' + stop + ' seed ' + seed);
      assert.ok(prizes.every((p) => p.v <= 300 && p.flips === 5));
      assert.ok(prizes.every((p) => entryTime(p) > s.time));
    }
  }
});

void test('two solo banks teach the pair before three different pigs fly with traffic', () => {
  for (const stop of [1, 3]) {
    const { prizes } = chart(1049, stop);
    assert.deepEqual(
      prizes.map((p) => p.actor),
      ['piggy'],
    );
  }
  const { prizes: pair, s } = chart(1049, 5);
  const [p, q] = pair;
  if (!p || !q) assert.fail('the first pair never arrived');
  assert.deepEqual(
    pair.map((n) => n.actor),
    ['piggy', 'biggles'],
  );
  assert.equal(q.side, p.side);
  assert.equal(Math.round((100 * (q.at - p.at)) / s.grid.beat), 100);
  const { prizes: litter, s: late } = chart(1049, 9);
  const [a, b, c] = litter;
  if (!a || !b || !c) assert.fail('the first trio never arrived');
  assert.deepEqual(
    litter.map((n) => n.actor),
    ['piggy', 'biggles', 'brunnhilde'],
  );
  assert.deepEqual([b.side, c.side], [-a.side, a.side]);
  const offset = (at: number) =>
    Math.round((100 * (at - a.at)) / late.grid.beat);
  assert.deepEqual(
    litter.map((n) => offset(n.at)),
    [0, 50, 150],
  );
  const traffic = late.chart.filter(
    (n) => n.kind === 'grunt' && n.at > a.at && offset(n.at) < 650,
  );
  assert.deepEqual(
    traffic.map((n) => offset(n.at)),
    [300, 500],
  );
});

void test('late sideshows shuffle in threes and keep their side and starting beat on Again', () => {
  for (const seed of [1, 411, 1014, 1024]) {
    const tickets: string[] = [];
    for (const stop of [30, 32, 34]) {
      const lineup = (elapsed: number) => {
        const { s, prizes } = chart(seed, stop, elapsed);
        return prizes.map((p) => ({
          actor: p.actor,
          side: p.side,
          beat: Math.round(((p.at - s.grid.zero) * 2) / s.grid.beat),
        }));
      };
      const live = lineup(129463);
      assert.deepEqual(lineup(0), live);
      tickets.push(live[0]?.actor ?? 'rest');
    }
    assert.deepEqual(
      new Set(tickets),
      new Set(['braces', 'gutterBall', 'rest']),
    );
  }
});

void test('a longer Rampage sweep waits until a fast bank is on the phone and gives it a full landing window', () => {
  const s = game();
  s.mods.reach = 1.25;
  s.meter.until = 2;
  const pig = prize(s, 'biggles', -1, 0.68);
  pig.flips = 5;
  pig.v = 300;
  advance(s, 'L');
  assert.ok(pig.d > 275);
  assert.equal(pig.flips, 5);
  for (let tick = 0; tick < 25; tick++) advance(s);
  advance(s, 'L');
  assert.equal(pig.flips, 4);
  assert.equal(pig.v, 200);
  assert.equal(pig.path.type, 'arc');
  assert.equal(pig.path.apex, 196);
});

void test('each seed sends both dating teeth and bowling through the first five levels in either order', () => {
  const orders = new Set<string>();
  for (let seed = 0; seed < 32; seed++) {
    const names: string[] = [];
    for (const stop of [2, 4]) {
      const { s, prizes } = chart(seed, stop);
      const [first, second] = prizes;
      if (!first || !second) assert.fail('missing act at stop ' + stop);
      assert.equal(
        s.chart.every((n) => entryTime(n) > s.time),
        true,
      );
      const ids = prizes.map((p) => p.actor);
      names.push(first.actor);
      if (first.actor === 'gutterBall') {
        assert.deepEqual(ids, [
          'gutterBall',
          'pulletPin',
          'pulletPin',
          'pulletPin',
        ]);
        assert.ok(prizes.every((p) => p.side === first.side));
        assert.ok(second.at - first.at >= 0.22);
      } else {
        assert.deepEqual(ids, ['braces', 'frenchie']);
        assert.equal(first.side, -second.side);
        assert.equal(first.at, second.at);
      }
    }
    orders.add(names.join('/'));
  }
  assert.deepEqual(orders, new Set(['braces/gutterBall', 'gutterBall/braces']));
});

function game() {
  const s = createFury({ seed: 88 });
  s.phase = 'wave';
  return s;
}

function prize(s: FuryState, actor: Enemy['actor'], side: Side, at: number) {
  const e = marchingSheep(s, at, side);
  e.kind = 'pinata';
  e.actor = actor;
  return e;
}

function date() {
  const s = game();
  s.mods.coins = 2;
  prize(s, 'braces', -1, 0.15);
  prize(s, 'frenchie', 1, 0.15);
  return s;
}

void test('two thumbs can make dentures snog in either order on one tick or up to 29 ticks apart', () => {
  for (const first of ['L', 'R'] as const) {
    const next = first === 'L' ? 'R' : 'L';
    for (const delay of [0, 1, 29, 30]) {
      const s = date();
      if (delay > 0) advance(s, first);
      for (let i = 1; i < delay; i++) advance(s);
      const out = delay > 0 ? advance(s, next) : advance(s, first, next);
      const bonus = out.filter((e) => e.type === 'jackpot');
      assert.deepEqual(
        bonus.map((ev) => [ev.prize, ev.coins]),
        delay > 29 ? [] : [['kiss', 24]],
      );
      assert.equal(s.tally.coins, delay > 29 ? 8 : 32);
      assert.equal(s.tally.hits, 2);
    }
  }
});

function alley(at: number) {
  const s = game();
  s.mods.rubber = true;
  prize(s, 'gutterBall', 1, at);
  for (let i = 1; i <= 3; i++) prize(s, 'pulletPin', 1, at + i * 0.24);
  return s;
}

void test('a PERFECT ball takes all three pins even during Rampage or an automatic nuke and never rebounds', () => {
  for (const mode of ['clean', 'armed', 'rage']) {
    const s = alley(0);
    if (mode === 'armed') {
      s.meter.weapon = 'nuke';
      s.meter.armed = true;
    }
    if (mode === 'rage') s.meter.until = 1;
    const out = advance(s, 'R');
    assert.equal(s.tally.kills, 1);
    assert.equal(s.missiles[0]?.actor, 'gutterBall');
    for (let i = 0; i < 26; i++) out.push(...advance(s));
    const kills = out.filter((ev) => ev.type === 'kill');
    assert.deepEqual(
      kills.map((ev) => ev.chain),
      [1, 2, 3, 4],
    );
    assert.equal(s.tally.coins, 20);
    assert.equal(s.missiles.length, 0);
    const bonus = out.filter((ev) => ev.type === 'jackpot');
    assert.deepEqual(
      bonus.map((ev) => ev.prize),
      ['strike'],
    );
  }
});

void test('a good ball leaves pins to kick separately and an ignored challenge costs no hearts', () => {
  const s = alley(0.15);
  advance(s, 'R');
  assert.equal(s.tally.coins, 2);
  assert.equal(s.missiles.length, 0);
  assert.equal(s.enemies.length, 3);
  for (let i = 0; i < 28; i++) advance(s);
  advance(s, 'R');
  for (let i = 0; i < 166; i++) advance(s);
  assert.equal(s.tally.kills, 2);
  assert.equal(s.tally.coins, 4);
  assert.equal(s.tally.hurts, 0);
});

void test('a real attacker gets the kick ahead of prizes and ordinary bowling leaves every pin standing', () => {
  const s = alley(0.07);
  const enemy = marchingSheep(s, 0.1, 1);
  const out = advance(s, 'R');
  assert.equal(out.find((e) => e.type === 'hit')?.uid, enemy.uid);
  for (let i = 0; i < 20; i++) advance(s);
  assert.equal(s.enemies.length, 4);
  assert.equal(s.tally.kills, 1);
});
