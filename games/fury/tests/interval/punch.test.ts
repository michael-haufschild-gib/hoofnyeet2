import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { STEP } from '../../src/sim/tuning';
import { CastView } from '../../src/view/cast';
import { Litter } from '../../src/view/arena/litter';
import { PonyView } from '../../src/view/pony-view';
import { marchingSheep, playButtons } from '../combat/entrants';
import { halftimeRail } from '../halftime/rail';
import { shaderCanvas } from '../support/shader-canvas';

async function rescue(t: TestContext) {
  shaderCanvas(t);
  const kit = await halftimeRail(t, 0);
  const { stage, show, art, s } = kit;
  const pony = new PonyView(art);
  const fx = new Litter().view;
  const cast = new CastView(fx, stage.decor, art);
  fx.addChild(pony.view);
  s.pony.defib = true;
  s.pony.hearts = 1;
  marchingSheep(s, -0.266, 1);
  const left = marchingSheep(s, 0.55, -1);
  const right = marchingSheep(s, 0.48, 1);
  cast.update(s, s.time, STEP, stage.layout.span);
  pony.update(s, s.time, STEP, 1);
  t.after(() => {
    cast.clear();
    fx.destroy({ children: true });
    pony.shadow.destroy({ context: true });
  });
  const saved: number[] = [];
  const events = playButtons(s);
  for (const ev of events) {
    if (ev.type === 'hurt') pony.hurt(s, ev);
    if (ev.type === 'revive') show.revive(s.time, pony, fx);
    if (ev.type !== 'kill' || ev.cause !== 'perk') continue;
    if (show.eject(s.time, ev.uid, ev.side, cast)) saved.push(ev.uid);
  }
  assert.deepEqual(saved, [left.uid, right.uid]);
  assert.equal(s.pony.hearts, 2);
  assert.equal(s.pony.defib, false);
  const layer = fx.getChildByLabel('defibrillator');
  const ghost = fx.getChildByLabel('escaping Buttercup', true);
  const head = pony.view.getChildByLabel(pony.rig.id)?.getChildByLabel('head');
  if (!layer || !ghost || !head) throw new Error('expected a live rescue');
  const mouth = () => layer.toLocal({ x: 31, y: 5 }, head);
  const pose = (age: number) => show.pose(s.time + age);
  return { ...kit, pony, layer, ghost, mouth, cast, pose };
}

void test('the plush captures the departing ghost and squeezes the two on-screen sheep away before a live mouth re-entry', async (t) => {
  const { layer, ghost, mouth, pose, sounds, pony, s } = await rescue(t);
  pose(0);
  const from = mouth();
  assert.equal(ghost.x, from.x);
  assert.equal(ghost.y, from.y);
  const ape = layer.getChildByLabel('Punch');
  const herd = layer.getChildrenByLabel('sheep');
  assert.equal(herd.length, 2);
  const hand = layer.getChildByLabel('right arm', true);
  if (!hand) throw new Error('right arm missing');
  pose(0.24);
  const open = hand.rotation;
  pose(0.4);
  assert.equal(ghost.parent, ape);
  assert.ok(Math.abs(open - hand.rotation) > 1);
  assert.deepEqual(sounds, []);
  pose(0.445);
  pose(0.445);
  assert.deepEqual(sounds, ['stuffing']);
  pose(0.562);
  const cotton = layer.getChildrenByLabel('stuffing');
  assert.equal(cotton.filter((p) => p.visible).length, 16);
  assert.ok(herd.every((p) => Math.abs(p.x) > 238 && p.y < -125));
  s.pony.aim = s.pony.aim === 1 ? -1 : 1;
  pony.update(s, s.time + 0.71, 0.71, 1);
  const to = mouth();
  assert.ok(Math.abs(to.x - from.x) > 30);
  pose(0.721);
  assert.equal(ghost.visible, false);
  assert.equal(ghost.x, to.x);
  assert.equal(ghost.y, to.y);
  pose(0.73);
  assert.deepEqual(sounds, ['stuffing', 'gulp']);
  pose(1.042);
  assert.equal(layer.destroyed, true);
  assert.deepEqual(
    herd.map((p) => p.destroyed),
    [true, true],
  );
});

void test('a rescue skipped past the squeeze plays only the gulp and a retry clears all ghost and cotton joints', async (t) => {
  const { layer, ghost, pose, sounds, show, s, cast } = await rescue(t);
  const skin = layer.getChildrenByLabel('sheep');
  const next = marchingSheep(s, 0.3, -1);
  cast.update(s, s.time, STEP, 290);
  assert.equal(show.eject(s.time + STEP, next.uid, next.side, cast), false);
  assert.ok((cast.where(next.uid)?.x ?? 0) < -100);
  pose(0.82);
  pose(0.82);
  assert.deepEqual(sounds, ['gulp']);
  show.clear();
  assert.equal(ghost.destroyed, true);
  assert.equal(layer.destroyed, true);
  assert.ok(skin.every((actor) => actor.destroyed));
  pose(1.2);
  assert.deepEqual(sounds, ['gulp']);
});
