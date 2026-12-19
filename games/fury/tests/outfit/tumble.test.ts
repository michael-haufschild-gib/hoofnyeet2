import assert from 'node:assert/strict';
import test from 'node:test';
import { loadPhysics } from '../../../../packages/physics/src/index';
import { FuryArt } from '../../src/view/art';
import { stageDeath } from '../../src/view/deaths';
import { DEAD_PONY, GoreWorld } from '../../src/view/pony/ragdoll';
import type { Show } from '../../src/view/show';
import { contactStage } from '../support/contacts';

async function firstFall(stage: ReturnType<typeof contactStage>) {
  const { actors, pony, s } = stage;
  const art = new FuryArt();
  const world = new GoreWorld(await loadPhysics(), 2300, 64, () => {});
  const show = {
    art,
    pony,
    stage: { shake() {}, zoomPunch() {} },
    cues: { play() {} },
    ink: { shock() {}, flash() {} },
    gore: {
      world: () => world,
      spray() {},
      giblets() {},
      stain() {},
      corpse() {},
      onSmack() {},
    },
  } as unknown as Show;
  s.phase = 'dead';
  s.tally.deaths = 1;
  try {
    stageDeath(show, s);
    const doll = actors.getChildByLabel(DEAD_PONY);
    if (!doll) assert.fail('Missing death rig');
    return { doll, world };
  } finally {
    art.dispose();
  }
}

void test('a right turn before the first death sends both Pinball boots away on their own hind legs', async (t) => {
  const stage = contactStage(t);
  const { s, pony, draw, advance } = stage;
  s.stop = 1;
  s.perks = ['pinball'];
  advance('R');
  for (let n = 0; n < 38; n++) advance();
  draw();
  assert.equal(pony.view.scale.x, -1);
  const boots = pony.view.getChildrenByLabel('pinball', true);
  assert.equal(boots.length, 2);
  const fitted = boots.map((boot) => ({
    leg: boot.parent?.parent?.label,
    at: boot.getGlobalPosition(),
  }));
  const { doll, world } = await firstFall(stage);
  try {
    assert.equal(doll.getChildrenByLabel('pinball', true).length, 2);
    assert.equal(pony.view.getChildrenByLabel('pinball', true).length, 0);
    for (const [i, boot] of boots.entries()) {
      const from = fitted[i];
      if (!from?.leg) assert.fail('Missing boot');
      const leg = doll.getChildByLabel(from.leg);
      assert.equal(leg?.getChildByLabel('pinball', true)?.uid, boot.uid);
      const at = boot.getGlobalPosition();
      assert.ok(Math.hypot(at.x - from.at.x, at.y - from.at.y) < 0.01);
    }
    world.advance(24);
    for (const boot of boots) assert.ok(boot.getGlobalPosition().y < -48);
  } finally {
    world.free();
  }
  assert.equal(boots.filter((boot) => boot.destroyed).length, 2);
});

void test('a left turn before the first death keeps the helmet, bean can and tail gear on their falling bones', async (t) => {
  const stage = contactStage(t);
  const { s, pony, draw, advance } = stage;
  s.perks = ['helmet', 'beans', 'tailwind'];
  advance('L');
  draw();
  assert.equal(pony.view.scale.x, 1);
  const { doll, world } = await firstFall(stage);
  try {
    world.advance(12);
    for (const [joint, id] of [
      ['head', 'helmet'],
      ['torso', 'beans'],
      ['tail', 'tailwind'],
    ] as const) {
      const part = doll.getChildByLabel(joint)?.getChildByLabel(id, true);
      assert.equal(part?.visible, true, id);
      assert.equal(pony.view.getChildByLabel(id, true), null);
    }
    assert.equal(doll.getChildByLabel('face:skull', true)?.visible, true);
  } finally {
    world.free();
  }
});
