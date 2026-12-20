import assert from 'node:assert/strict';
import test from 'node:test';
import { FOOTWORK } from '../../src/sim/footwork';
import type { FootCode, FootMark } from '../../src/sim/types/footwork';
import type { FuryEvent } from '../../src/sim/types/types';
import { CONTACT_LANE } from '../../src/view/pony/strike';
import { liveCommand } from '../moves/fixture';
import { knockoutScreen } from '../interval/knockout';

const at = { x: -143, y: -69, h: 104 };
const boot = { code: 'LLRR.LLR', side: -1 } as const;
const book = { code: 'LLRR.RR', side: 1 } as const;
const fact = {
  uid: 42,
  x: -148,
  y: 16,
  side: -1,
  kind: 'grunt',
  grade: 'good',
} as const;
const dead = {
  ...fact,
  type: 'kill',
  actor: 'sheep',
  cause: 'special',
  points: 80,
  chain: 1,
} as const;

function fire(footwork: FootMark): FuryEvent {
  return { type: 'special', stage: 'fire', id: 'quake', footwork };
}
function contact(mark: FootMark, strike = 0): FuryEvent {
  return {
    ...fact,
    type: 'hit',
    source: 'special',
    footwork: { ...mark, strike, order: 0 },
  };
}
function troupes(set: Awaited<ReturnType<typeof liveCommand>>) {
  return set.stage.actors.children.filter(
    (child) => child.label === 'Power moves' && child.visible,
  );
}

void test('two moves from the same family both draw their hits, retain independent sound and stay behind the horse through recovery', async (t) => {
  const scene = await liveCommand(t, at);
  const { show, s, step, stage, context } = scene;
  step(10, fire(boot));
  const opener = troupes(scene)[0];
  if (!opener) assert.fail('Missing court');
  const firstVoices = context.started.slice();
  step(85, fire(book));
  assert.equal(troupes(scene).length, 2);
  assert.ok(firstVoices.length > 0);
  assert.equal(firstVoices.filter((v) => v.stopAt !== null).length, 0);
  step(123, contact(book));
  const second = troupes(scene).find((child) => child !== opener);
  if (!second) assert.fail('No second cast');
  assert.equal(second.getChildByLabel('contact 1', true)?.visible, true);
  assert.equal(opener.getChildByLabel('contact 1', true)?.visible, false);
  step(189, contact(boot), dead);
  const face = opener.getChildByLabel('defendant 1', true);
  if (!face) assert.fail('No victim at the boot');
  assert.equal(face.visible, true);
  stage.shake(0.22);
  stage.zoomPunch(0.04);
  stage.frame(1 / 60, 0);
  const point = stage.world.toGlobal(at);
  const global = face.getGlobalPosition();
  assert.ok(Math.abs(global.x - point.x) < 0.01);
  assert.ok(Math.abs(global.y - point.y) < 0.01);
  show.pose(s, s.time, 7);
  assert.ok(troupes(scene).every((child) => child.zIndex < 7));
  step(256, contact(book, 2));
  assert.equal(second.getChildByLabel('contact 3', true)?.visible, true);
  assert.equal(opener.getChildByLabel('kidney 1', true)?.visible, true);
  step(295);
  assert.equal(troupes(scene).length, 1);
  step(402);
  assert.equal(troupes(scene).length, 0);
  assert.equal(show.onStage, false);
});

void test('if two attacks hit the same tank on the same tick only the killing one takes the body', async (t) => {
  const scene = await liveCommand(t, at);
  const { step } = scene;
  step(0, fire(boot));
  const first = troupes(scene)[0];
  step(8, fire(book));
  step(179, contact(boot), contact(book, 2), dead);
  const other = troupes(scene).find((child) => child !== first);
  assert.equal(first?.getChildByLabel('defendant 1', true)?.visible, false);
  assert.equal(first?.getChildByLabel('contact 1', true)?.visible, true);
  assert.equal(other?.getChildByLabel('defendant 3', true)?.visible, true);
});

void test('chaining across all fifty pages keeps a bounded pool and drops every borrowed actor on travel', async (t) => {
  const scene = await liveCommand(t, at);
  const { stage, s, step, show } = scene;
  const played: FootCode[] = [];
  for (const [i, piece] of FOOTWORK.entries()) {
    const w = i % 2 ? 568 : 320;
    stage.resize(knockoutScreen(w, 888 - w));
    stage.frame(0, 0);
    step(i * 83, fire(piece));
    const held = troupes(scene);
    assert.ok(held.length > 0 && held.length <= 6);
    assert.equal(
      held.every((view) => view.zIndex < CONTACT_LANE),
      true,
    );
    played.push(piece.code);
  }
  assert.equal(new Set(played).size, 50);
  s.phase = 'travel';
  step(50 * 83);
  assert.equal(troupes(scene).length, 0);
  assert.ok(
    stage.actors.children.filter((x) => x.label === 'Power moves').length <= 2,
  );
  show.dispose();
  assert.equal(stage.actors.getChildByLabel('Power moves'), null);
});
