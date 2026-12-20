import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { KNOCKOUT_CUES } from '../../src/content/finish';
import { wound } from '../../src/sim/combat/blast';
import { Acts } from '../../src/view/gear/acts';
import { curtainCall } from '../../src/view/headliners/exit';
import type { Show } from '../../src/view/show';
import {
  mountShowground,
  pieceOfShowground,
  closeToPin,
} from '../scenery/box-seat';
import { stepOnce } from '../support/fury-bot';

async function candyExit(t: TestContext, snapped: boolean) {
  const { cast, art, fit, paper, world, rig, frame, rival } =
    await mountShowground(t, 1);
  const layout = fit(320, 568);
  if (snapped) rig.wreck(0);
  frame(4);
  const { s, host, body, draw } = rival();
  if (snapped) {
    frame(4.53);
    for (
      let i = 0;
      i < 480 && (host.path.type !== 'lunge' || host.d >= 180);
      i++
    )
      stepOnce(s);
    draw();
    frame(4.66);
    assert.equal(rig.flight.children.filter((c) => c.visible).length, 12);
    frame(5.55);
  }
  const extras = new Acts(world);
  const pieces: string[] = [];
  const closingAge = 0.21;
  const show = {
    cast,
    art,
    extras,
    machinery: extras,
    stage: { layout, world, closingAge, scenery: { live: paper } },
    gore: { corpse: (_: unknown, exit: string) => pieces.push(exit) },
  } as unknown as Show;
  const arm = pieceOfShowground(body, 'last rep');
  const small = arm.scale.x;
  wound(s, host, host.hp, 'kick', 'perfect');
  const ev = stepOnce(s).find((e) => e.type === 'kill' && e.uid === host.uid);
  if (!ev || ev.type !== 'kill') throw new Error('No jaw knockout');
  curtainCall(show, ev, s.time, () => pieces.push('shatter'));
  t.after(() => extras.clear());
  const tick = (k: number) =>
    extras.update(k * (KNOCKOUT_CUES.breakup - closingAge));
  return { arm, small, tick, body, pieces, world, fit, layout, extras };
}

void test('Jawbreaker takes one uppercut from the swallowed pig after the ring has already shed its teeth', async (t) => {
  const { arm, small, tick, body, pieces, world, fit, layout } =
    await candyExit(t, true);
  const glove = pieceOfShowground(body, 'wind-up glove');
  const lower = pieceOfShowground(body, 'lower');
  const rig = pieceOfShowground(body, 'jawbreaker');
  const hand = arm.parent;
  if (!hand) throw new Error('No hand on the gum');
  assert.ok(
    rig.getChildIndex(pieceOfShowground(rig, 'upper')) <
      rig.getChildIndex(hand),
  );
  assert.ok(
    rig.getChildIndex(hand) <
      rig.getChildIndex(pieceOfShowground(rig, 'leftEye')),
  );
  const teeth = pieceOfShowground(body, 'false');
  const shoulder = () => lower.toGlobal({ x: -179, y: -3 });
  for (const [width, height, delta] of [
    [320, 568, 0.49],
    [568, 320, 0.18],
  ] as const) {
    Object.assign(layout, fit(width, height));
    world.rotation += 0.018;
    tick(delta);
    assert.equal(arm.visible, true);
    assert.ok(arm.scale.x > 2.6 * small);
    const elbow = arm.toGlobal({ x: 0, y: 0 });
    closeToPin(elbow.x, shoulder().x);
    closeToPin(elbow.y, shoulder().y);
    const fist = arm.toGlobal({ x: 53, y: -79 });
    const bite = glove.toGlobal(glove.pivot);
    closeToPin(bite.x, fist.x);
    closeToPin(bite.y, fist.y);
    assert.equal(glove.visible, true);
    assert.equal(teeth.renderable, false);
    assert.ok(fist.y < elbow.y - 30);
    assert.ok(fist.y > 30 && fist.y < layout.ground);
    for (const key of ['leftEye', 'rightEye']) {
      const eye = pieceOfShowground(body, key).toGlobal({ x: 0, y: 0 });
      assert.ok(eye.x >= 10 && eye.x < width - 10);
      assert.ok(eye.y >= 10 && eye.y < fist.y - 10);
    }
    assert.ok(
      body.getChildrenByLabel('gum spray', true).some((drop) => drop.visible),
    );
  }
  tick(0.31);
  assert.equal(teeth.renderable, true);
  assert.equal(glove.visible, false);
  assert.deepEqual(pieces, []);
  tick(0.03);
  assert.deepEqual(pieces, [
    'fling',
    'fling',
    'fling',
    'fling',
    'fling',
    'lens',
    'shatter',
  ]);
  assert.equal(arm.destroyed, true);
  assert.equal(glove.destroyed, true);
});

void test('an early lethal hit preserves the first doughnut launch instead of adding a second hit', async (t) => {
  const { body, tick, pieces } = await candyExit(t, false);
  tick(1.01);
  assert.equal(body.getChildByLabel('wind-up glove', true), null);
  assert.deepEqual(pieces, []);
  tick(10);
  assert.equal(pieces.at(-1), 'shatter');
});

void test('a reset while the fist is raised releases the glove without shattering a second actor', async (t) => {
  const { body, arm, extras, tick, pieces } = await candyExit(t, true);
  tick(0.55);
  const glove = pieceOfShowground(body, 'wind-up glove');
  extras.clear();
  tick(2);
  assert.equal(arm.destroyed, true);
  assert.equal(glove.destroyed, true);
  assert.deepEqual(pieces, []);
});
