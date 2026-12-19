import assert from 'node:assert/strict';
import test from 'node:test';
import { flipOver } from '../../src/sim/combat/paths';
import { createFury } from '../../src/sim/sim';
import { STEP } from '../../src/sim/tuning';
import type { Side } from '../../src/sim/types/types';
import { flightTurn } from '../../src/view/players/motion';
import { marchingSheep } from '../combat/entrants';
import { contactStage } from '../support/contacts';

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

void test('a dodger crossing during a delayed heel hold keeps turning toward the landing on either wing', (t) => {
  for (const side of [-1, 1] as const) {
    for (const interval of [12, 10, 8]) {
      const { s, cast, draw, advance, actors } = contactStage(t);
      s.grid.beat = 37 * STEP;
      const e = marchingSheep(s, STEP, side);
      e.kind = 'dodger';
      e.actor = 'stiff';
      e.flips = 1;
      draw();
      const body = actors.getChildByLabel(e.actor);
      if (!body) throw new Error('Missing dodger');
      const events = advance(side > 0 ? 'R' : 'L');
      assert.equal(events.find((ev) => ev.type === 'flip')?.uid, e.uid);
      for (let i = 1; i < interval; i++) advance();
      draw();
      assert.equal(cast.blows.held(e.uid), true);
      assert.equal(body.rotation, 0);
      let last = 0;
      while (e.path.type === 'arc') {
        for (let i = 0; i < interval; i++) advance();
        draw();
        const pitch =
          e.path.type === 'arc' ? -side * body.rotation : Math.PI * 2;
        assert.ok(pitch > last, 'reversed on step ' + s.step);
        assert.ok(pitch - last <= Math.PI + 1e-7, 'skipped a half turn');
        last = pitch;
        const angle: number = body.rotation;
        draw();
        assert.equal(body.rotation, angle);
      }
      assert.equal(e.side, -side);
      assert.equal(body.rotation, 0);
    }
  }
});
