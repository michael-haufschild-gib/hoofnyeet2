import assert from 'node:assert/strict';
import test, { before, type TestContext } from 'node:test';
import type { ActorId } from '../../../src/sim/content/roster';
import { createFury } from '../../../src/sim/sim';
import type { pictureOf } from '../../../src/view/gear/acts';
import { bookRoadshow } from '../../../src/view/players/booking';
import { PARTS } from '../../../src/view/players/directory';
import { Player } from '../../../src/view/players/player';
import { costumePath } from '../../../src/view/players/program';
import { booking } from '../../../src/view/players/roles';
import { marchingSheep } from '../../combat/entrants';
import { isPaintedSprite, theatre } from '../../support/theatre';

before(() => bookRoadshow());

async function props(t: TestContext, actor: ActorId) {
  const art = theatre(t, 576, 432);
  const sheet = PARTS.get(actor);
  if (!sheet) assert.fail(actor);
  await art.load(costumePath(sheet.page));
  const player = new Player(actor, art);
  t.after(() => player.view.destroy());
  const e = marchingSheep(createFury({ seed: 11 }), 0, -1);
  e.actor = actor;
  const { plan } = booking(actor);
  const part = (cell: number) => {
    const slot = plan.joints.find((j) => j[2] === cell);
    if (!slot) assert.fail('Missing cut ' + cell);
    const item = player.view
      .getChildByLabel(slot[0], true)
      ?.children.find(isPaintedSprite);
    if (!item) assert.fail(slot[0]);
    return item;
  };
  player.update(e, 300, 0);
  return { player, e, part };
}

type Cut = ReturnType<typeof pictureOf>;

// Express a painted pixel in a second cut's own texture frame.
function project(from: Cut, x: number, y: number, to: Cut) {
  const a = from.texture.frame,
    b = to.texture.frame;
  const p = to.toLocal(
    { x: x - a.width * from.anchor.x, y: y - a.height * from.anchor.y },
    from,
  );
  return { x: p.x + b.width * to.anchor.x, y: p.y + b.height * to.anchor.y };
}

void test('the washer covers the open hinge and the tumbling pig stays inside its glass on approach', async (t) => {
  const { player, e, part } = await props(t, 'washer');
  const tub = part(0),
    glass = part(1),
    pig = part(2);
  for (const d of [400, 200, 60]) {
    for (let i = 0; i < 60; i++) {
      player.update(e, d, e.born + i / 60);
      for (const x of [12, 100]) {
        const p = project(tub, x, 75, glass);
        assert.ok(Math.hypot(p.x - 69, p.y - 72) < 63, 'exposed door at ' + i);
      }
      for (const [x, y] of [
        [22, 43],
        [129, 71],
        [86, 20],
        [64, 113],
      ] as const) {
        const p = project(pig, x, y, glass);
        assert.ok(
          Math.hypot((p.x - 69) / 44, (p.y - 72) / 49) < 1.1,
          'pig outside the door at ' + i,
        );
      }
    }
  }
});

void test('the time machine keeps the moving arc on both electrodes as its dial winds back and forth', async (t) => {
  const { player, e, part } = await props(t, 'timeMachine');
  const clock = part(0),
    arc = part(3);
  for (let d = 534; d >= 60; d -= 3) {
    player.update(e, d, 0);
    for (const [x, y, stud, height] of [
      [6, 66, 24, 21],
      [136, 75, 115, 20],
    ] as const) {
      const p = project(arc, x, y, clock);
      assert.ok(
        Math.hypot(p.x - stud, p.y - height) < 7,
        'loose current at ' + d,
      );
    }
  }
});

void test('the toast keeps its crust inside the helmet and its chin just behind the collar through the full run', async (t) => {
  const { player, e, part } = await props(t, 'toastonaut');
  const suit = part(0),
    toast = part(1),
    helmet = part(3),
    collar = part(4);
  assert.equal(collar.texture.source, suit.texture.source);
  assert.ok((collar.parent?.zIndex ?? 0) > (toast.parent?.zIndex ?? 0));
  for (let d = 540; d >= 60; d -= 2) {
    player.update(e, d, 0);
    const seam = project(collar, 0, 0, suit);
    assert.ok(Math.hypot(seam.x - 33, seam.y - 54) < 0.001, 'collar slipped');
    const crust = project(toast, 70, 129, suit);
    const lip = project(toast, 79, 114, suit);
    assert.ok(crust.y >= seam.y && lip.y < seam.y, 'slice unseated at ' + d);
    for (const [x, y] of [
      [32, 24],
      [99, 8],
      [122, 45],
    ] as const) {
      const p = project(toast, x, y, helmet);
      assert.ok(
        Math.hypot(p.x - 72, p.y - 72) < 63,
        'crust through dome at ' + d,
      );
    }
  }
});
