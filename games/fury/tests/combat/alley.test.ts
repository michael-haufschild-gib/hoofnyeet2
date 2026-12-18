import assert from 'node:assert/strict';
import test from 'node:test';
import { furySim, type FuryAction } from '../../src/sim/def';
import type { PerkId } from '../../src/sim/types/perk-ids';
import type { FuryEvent, FuryState, Note } from '../../src/sim/types/types';
import { marchingSheep } from './entrants';

function alley(at: number, perks: PerkId[], offstage = false) {
  const s = furySim.create({ seed: 88, perks }, []);
  s.phase = 'wave';
  const ball = Object.assign(marchingSheep(s, at, 1), {
    actor: 'gutterBall',
    kind: 'pinata',
    v: 260,
  } as const);
  for (let i = 1; i <= 3; i++) {
    const pin: Note = {
      kind: 'pinata',
      actor: 'pulletPin',
      side: 1,
      at: at + i * 0.24,
      v: 260,
      hp: 1,
      flips: 0,
      ammo: 0,
      cloak: false,
      wait: false,
      size: 1,
    };
    if (offstage) s.chart.push(pin);
    else Object.assign(marchingSheep(s, pin.at, 1), pin);
  }
  return { s, ball };
}

function roll(
  { s, ball }: ReturnType<typeof alley>,
  inputs: Record<number, FuryAction> = {},
) {
  const out: FuryEvent[] = [];
  for (let tick = 1; tick <= 480; tick++) {
    const key = inputs[tick];
    const taps: FuryAction[] = key ? [key] : [];
    if (s.time >= ball.at - 0.05 && s.enemies.includes(ball) && !key)
      taps.push('R');
    furySim.step(s, taps, out);
    if (!s.enemies.length && !s.missiles.length && !s.chart.length) break;
  }
  assert.equal(
    out.find((e) => e.type === 'launch' && e.uid === ball.uid)?.type,
    'launch',
  );
  const killed = out.filter((e) => e.type === 'kill');
  assert.deepEqual(
    killed.filter((e) => e.actor === 'pulletPin').map((e) => e.chain),
    [2, 3, 4],
  );
  assert.deepEqual(
    out.filter((e) => e.type === 'jackpot').map((e) => e.coins),
    [12],
  );
  return out;
}

function bite(s: FuryState) {
  marchingSheep(s, -0.2, -1);
}

void test('emergency beans cannot knock the ball behind its pins or the pins out of range during the roll', () => {
  for (const at of [0.8, 0]) {
    const game = alley(at, ['beans']);
    const out = roll(game, at > 0 ? { 1: 'L' } : { 3: 'L' });
    assert.equal(out.filter((e) => e.type === 'beans').length, 1);
  }
});

void test('damage recoil keeps the lane in order when only the ball is in reach', () => {
  const game = alley(0.3, []);
  bite(game.s);
  roll(game);
  assert.equal(game.s.tally.hurts, 1);
});

void test('flushing the queue before all pins arrive still pays for a perfect launch', () => {
  const game = alley(1.75, ['flush'], true);
  bite(game.s);
  roll(game);
  assert.equal(game.s.tally.hurts, 1);
});

void test('Black Hole and Defib clear hostiles without eating a launched bowling ball', () => {
  for (const perk of ['blackhole', 'defib'] as const) {
    const game = alley(0, [perk]);
    const { s } = game;
    if (perk === 'defib') {
      s.pony.hearts = 1;
      s.pony.mendAt = 10;
    }
    bite(s);
    const foe = marchingSheep(s, 1.3, -1);
    const out = roll(game);
    assert.equal(
      out.find((e) => e.type === 'kill' && e.uid === foe.uid)?.type,
      'kill',
    );
    assert.equal(s.tally.hurts, 1);
  }
});

void test('the ball still gives a thumb a breather behind a real attacker on the same leg', () => {
  const game = alley(0.01, []);
  const foe = marchingSheep(game.s, 0, 1);
  const out = roll(game, { 1: 'R', 25: 'R' });
  const hits = out.filter((e) => e.type === 'hit');
  assert.deepEqual(
    hits.map((e) => e.uid),
    [foe.uid, game.ball.uid],
  );
});
