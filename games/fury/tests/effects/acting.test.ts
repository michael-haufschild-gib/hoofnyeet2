import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { lungeSpan } from '../../src/sim/combat/paths';
import { createFury } from '../../src/sim/sim';
import { Litter } from '../../src/view/arena/litter';
import { FuryArt } from '../../src/view/art';
import { CastView, windingUp } from '../../src/view/cast';
import { marchingSheep } from '../combat/entrants';

function troupe(t: TestContext) {
  const art = new FuryArt();
  const performers = new Litter().view;
  const floor = new Litter().view;
  const cast = new CastView(performers, floor, art);
  const s = createFury({ seed: 11 });
  t.after(() => {
    cast.clear();
    assert.equal(floor.children.length, 0);
    performers.destroy({ children: true });
    floor.destroy({ children: true });
    art.dispose();
  });
  return { s, performers, cast };
}

void test('the first Combine finishes winding up when its slow lunge starts moving', () => {
  const s = createFury({ seed: 11 });
  const e = marchingSheep(s, 1, 1);
  e.kind = 'boss';
  e.actor = 'baler';
  e.path = { type: 'lunge', d: 250, span: lungeSpan(0) };
  assert.equal(windingUp(e, 0.3), true);
  assert.equal(windingUp(e, 0.32), false);
});

void test('the bomber and boss signal danger without cycling brightness during windup', (t) => {
  for (const kind of ['bomber', 'boss'] as const) {
    const { s, cast, performers } = troupe(t);
    const e = marchingSheep(s, 1.5, 1);
    e.kind = kind;
    e.actor = kind === 'boss' ? 'baler' : 'tnt';
    if (kind === 'boss') e.path = { type: 'lunge', d: 250, span: lungeSpan(0) };
    const tint = new Set();
    for (let tick = 28; tick <= 78; tick++) {
      cast.update(s, tick / 120, 1 / 120, 290);
      const body = performers.children.find((view) => view.label === e.actor);
      if (!body) throw new Error(e.actor + ' vanished');
      tint.add(body.tint);
    }
    assert.equal(tint.size, 1);
  }
});
