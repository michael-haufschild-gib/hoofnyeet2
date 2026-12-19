import assert from 'node:assert/strict';
import test from 'node:test';
import { SWEEP_TIME } from '../../src/sim/combat/supers';
import type { Evidence } from '../../src/view/arena/evidence';
import { weaponStage } from '../support/weapon-stage';
import { bossBout } from '../combat/late-cast';
import { PERCH } from '../../src/sim/combat/blast';

void test('a black hole on Jawbreaker’s wing leaves its entire pupil between Buttercup and the boss at 16 by 9', async (t) => {
  const { show, actors, cast, art, layout } = await weaponStage(t, 1280, 720);
  const { s, host } = bossBout(1);
  await art.prepareStop(s.route, 1);
  host.path = { type: 'hold', d: PERCH };
  host.x = host.side * PERCH;
  host.d = PERCH;
  cast.update(s, s.time, 0, layout.span);
  const centre = () => {
    show.update(0.43);
    const well = actors.children
      .find((part) => part.zIndex === -1)
      ?.children.at(-1);
    if (!well) throw new Error('Missing gravity well');
    return well.x * host.side;
  };
  show.fire('vortex', host.side);
  // Jawbreaker's raised eyebrows extend 122 world units from the perch.
  const pupil = Math.min(
    73,
    layout.span * 0.169,
    (layout.ground / layout.zoom) * 0.18,
  );
  const x = centre();
  assert.ok(
    x > 0 && x + pupil <= PERCH - 122,
    'whole pupil must clear the brow, centre at ' + x,
  );
  show.fire('vortex', host.side === 1 ? -1 : 1);
  assert.equal(centre(), -layout.span * 0.55);
});

function mark(evidence: Evidence, at: number) {
  evidence.mark(at, 16);
  evidence.update(0, 2.3);
  const tent = evidence.view.children.at(-1);
  const number = tent?.children[1];
  if (!tent || !number || !('text' in number))
    throw new Error('Unnumbered tent');
  return { tent, number };
}

void test('the disc steals a tooth and a loose helmet, then pins the same numbered tents to the same two flailing sheep', async (t) => {
  const { show, feed, evidence, tins, tooth, actors } = await weaponStage(t);
  const first = mark(evidence, -157);
  const second = mark(evidence, 229);
  evidence.update(0, 8.1);
  assert.ok(first.tent.alpha < 0.3);
  const enamel = tooth();
  show.fire('vortex', 1);
  const p = feed();
  const q = feed();
  const spot = {
    x: 144,
    y: -65,
    tall: 100,
    side: 1,
    lean: 0,
    alpha: 1,
    lane: 1,
  } as const;
  tins.hold(803, spot, 1);
  tins.hold(305, { ...spot, x: -180 }, 1);
  const loose = actors.children.at(-2);
  const worn = actors.children.at(-1);
  tins.update(new Set([305]), 0.016);
  assert.equal(evidence.view.children.length, 0);
  show.update(0.16);
  assert.equal(loose?.parent?.label, 'lost property');
  assert.equal(enamel.parent?.label, 'lost property');
  assert.equal(worn?.parent, actors);
  assert.equal(first.tent.parent?.label, 'lost property');
  assert.notEqual(first.tent.x, -157);
  show.update(0.46);
  show.update(0.27);
  assert.equal(p.view.visible, false);
  assert.equal(q.view.visible, false);
  show.update(SWEEP_TIME - 0.79);
  show.update(0.39);
  assert.deepEqual([first.number.text, second.number.text], ['1', '2']);
  assert.equal(first.tent.visible, true);
  assert.equal(first.tent.alpha, 1);
  assert.equal(second.tent.visible, true);
  assert.equal(first.tent.x, p.view.x);
  assert.equal(second.tent.x, q.view.x);
  assert.ok(Math.abs(first.tent.y - p.view.y) < 32);
  const foot = p.contact.y;
  show.update(0.06);
  assert.notEqual(p.contact.y, foot);
  assert.equal(first.tent.x, p.view.x);
  show.update(0.88);
  for (const piece of [first.tent, second.tent, p.view, q.view, loose, enamel])
    assert.equal(piece?.destroyed, true);
  assert.equal(worn?.parent, actors);
  assert.equal(mark(evidence, 90).number.text, '3');
});

void test('interrupting a black hole before the belch frees every confiscated piece without resetting the track counter', async (t) => {
  const { show, feed, evidence, tooth, actors } = await weaponStage(t);
  const tent = mark(evidence, 127).tent;
  const enamel = tooth();
  show.fire('vortex', -1);
  const sheep = feed().view;
  show.update(0.82);
  assert.equal(sheep.parent?.label, 'lost property');
  show.clear();
  assert.equal(actors.children.length, 0);
  assert.deepEqual(
    [tent.destroyed, enamel.destroyed, sheep.destroyed],
    [true, true, true],
  );
  assert.equal(mark(evidence, 108).number.text, '2');
});
