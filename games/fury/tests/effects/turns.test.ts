import assert from 'node:assert/strict';
import test from 'node:test';
import { flipOver } from '../../src/sim/combat/paths';
import { createFury } from '../../src/sim/sim';
import type { Side } from '../../src/sim/types/types';
import { flightTurn } from '../../src/view/players/motion';
import { marchingSheep } from '../combat/entrants';

/** Absolute angle of the tumbling body on each sampled frame. */
function turn(side: Side, samples: number[]) {
  const s = createFury({ seed: 11 });
  const e = marchingSheep(s, 0, side);
  e.kind = 'dodger';
  e.actor = 'buck';
  flipOver(e, 0, 0.6, 215);
  return samples.map((t) => flightTurn(e, t * 0.6, 0));
}

void test('a tumbling dodger keeps rotating toward its landing after crossing the pony', () => {
  for (const side of [-1, 1] as const) {
    const sequence = turn(side, [0, 0.15, 0.45, 0.66, 0.9]);
    const deltas = sequence
      .slice(1)
      .map((angle, i) => Math.sign(angle - (sequence[i] ?? 0)));
    assert.deepEqual(deltas, [-side, -side, -side, -side]);
    assert.ok(Math.abs((sequence.at(-1) ?? 0) + side * 2 * Math.PI) < 0.3);
  }
});

void test('the same flip drawn at the crest in one frame or eleven has the same pitch', () => {
  const many = Array.from({ length: 11 }, (_, i) => i / 20);
  assert.equal(turn(-1, [0.5])[0], Math.PI);
  assert.deepEqual(turn(-1, [0.5]), turn(-1, many).slice(-1));
});
