import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { POSE_STRIDE, slotAt } from '../../../../packages/rig/src/index';
import { createFury } from '../../src/sim/sim';
import { STEP } from '../../src/sim/tuning';
import { FuryArt } from '../../src/view/art';
import { PonyView } from '../../src/view/pony-view';
import { marchingSheep } from '../combat/entrants';
import { shaderCanvas } from '../support/shader-canvas';

function sitter(t: TestContext) {
  shaderCanvas(t);
  const art = new FuryArt();
  const pony = new PonyView(art);
  const s = createFury({ seed: 87 });
  s.phase = 'wave';
  s.since = 0;
  s.time = 0;
  const head = slotAt(pony.rig, 'head');
  const part = (name: string) => {
    const piece = pony.view.getChildByLabel(name, true);
    if (!piece) throw new Error('Missing portrait detail ' + name);
    return piece;
  };
  const draw = (tick: number) => {
    const dt = (tick - s.step) * STEP;
    s.step = tick;
    s.time = tick * STEP;
    pony.update(s, s.time, dt, 1);
    return pony.rig.attachments[pony.pose.attachment[head] ?? -1];
  };
  draw(0);
  t.after(() => {
    pony.view.destroy({ children: true });
    pony.shadow.destroy({ context: true });
    art.dispose();
  });
  return { s, pony, draw, part };
}

void test('Buttercup looks over either shoulder at the closer attacker, then blinks under her own helmet', (t) => {
  const { s, part, draw } = sitter(t);
  const left = marchingSheep(s, 0.1, -1);
  left.d = 99;
  left.y = 0;
  const right = marchingSheep(s, 0.3, 1);
  right.d = 150;
  right.y = 140;
  s.pony.aim = -1;
  draw(1);
  assert.equal(part('pupil').x, 5.6);
  assert.ok(part('pupil').y > -4.6);
  left.d = 230;
  draw(2);
  assert.equal(part('pupil').x, 9.8);
  assert.ok(part('pupil').y < -4.6);
  s.pony.aim = 1;
  draw(4);
  assert.equal(part('pupil').x, 5.6);
  draw(110);
  assert.deepEqual(
    [Math.round(part('lid').height), part('pupil').visible],
    [24, false],
  );
  draw(130);
  assert.deepEqual([part('lid').visible, part('pupil').visible], [false, true]);
});

void test('the cheek joins the moving shoulder through a high kick, the contact dodge and a change of coat', (t) => {
  const { s, pony, part, draw } = sitter(t);
  const neck = part('neck');
  const h = (pony.rig.boneIndex.get('head') ?? -1) * POSE_STRIDE;
  const b = (pony.rig.boneIndex.get('body') ?? -1) * POSE_STRIDE;
  const w = pony.pose.world;
  const at = (index: number, axis: number, x: number, y: number) =>
    (w[index + 4 + axis] ?? 0) +
    (w[index + axis] ?? 0) * x +
    (w[index + axis + 2] ?? 0) * y;
  let slip = 0;
  for (const side of [-1, 1] as const) {
    s.stop += 3;
    s.pony.aim = side;
    const start = s.step;
    pony.kick(s, { type: 'kick', side, grade: 'perfect', d: 103, y: 74 });
    pony.strike(side, side * 104, -115, s.time);
    for (let tick = 0; tick < 35; tick += 2) {
      draw(start + tick);
      assert.equal(neck.visible, true);
      const x = neck.x - Math.sin(neck.rotation) * (neck.height - 8);
      const y = neck.y + Math.cos(neck.rotation) * (neck.height - 8);
      for (const i of [0, 1])
        slip = Math.max(slip, Math.abs(at(h, i, x, y) - at(b, i, 39, 9)));
    }
  }
  assert.ok(slip < 0.00001, String(slip));
  assert.equal(pony.view.getChildrenByLabel('neck', true).length, 1);
  assert.equal(part('fringe').parent?.children.at(-1), part('fringe'));
});

void test('a kissing jackpot gets a love-struck double take and puckered lips until a real hit interrupts it', (t) => {
  const { s, pony, draw } = sitter(t);
  pony.celebrate(s, { type: 'jackpot', prize: 'kiss', x: 0, y: 0, coins: 5 });
  assert.equal(draw(4), 'face:smitten');
  assert.equal(draw(54), 'face:purse');
  pony.hurt(s, { type: 'hurt', uid: 9, side: 1, actor: 'sheep', hearts: 2 });
  assert.equal(draw(60), 'face:singed');
  assert.equal(draw(90), 'face:spiral');
  s.pony.hearts = 1;
  assert.equal(draw(134), 'face:spring');
});

void test('a paid juggle gets a wink while flipping a shield alone cannot, and a bowling jackpot lands a wiggling moustache', (t) => {
  const { s, pony, draw, part } = sitter(t);
  pony.celebrate(s, { type: 'flip', uid: 6, side: 1 });
  assert.equal(draw(4), 'head');
  pony.celebrate(s, { type: 'flip', uid: 2, side: -1, coins: 3 });
  assert.equal(draw(6), 'face:wink');
  pony.celebrate(s, {
    type: 'jackpot',
    prize: 'strike',
    coins: 12,
    x: -110,
    y: 0,
  });
  assert.equal(draw(22), 'face:wink');
  assert.equal(draw(64), 'face:smirk');
  const whiskers = part('moustache');
  assert.equal(whiskers.visible, true);
  const before = whiskers.y;
  draw(83);
  assert.ok(Math.abs(whiskers.y - before) > 0.45);
  draw(144);
  assert.equal(whiskers.visible, false);
});

void test('later curtain calls blow a bubble, pop it across the muzzle and reveal the diva tongue after the tenth stop', (t) => {
  const { s, part, draw } = sitter(t);
  s.phase = 'clear';
  s.stop = 4;
  assert.equal(draw(23), 'face:purse');
  const before = part('gum').width;
  draw(78);
  assert.ok(part('gum').width > before + 30);
  assert.equal(draw(89), 'face:aghast');
  assert.deepEqual([part('gum').visible, part('pop').visible], [false, true]);
  s.since = s.time;
  s.stop = 9;
  assert.equal(draw(123), 'face:trumpet');
  assert.equal(draw(155), 'face:roar');
  assert.equal(part('tongue').visible, true);
  const angle = part('tongue').rotation;
  draw(176);
  assert.ok(Math.abs(angle - part('tongue').rotation) > 0.11);
});

void test('Buttercup looks at the entering chipper and immediately wheels around to buck with her rear legs when tapped', (t) => {
  const { s, pony, draw } = sitter(t);
  s.phase = 'boss';
  s.pony.aim = -1;
  s.pony.lastKick.at = -1;
  const boss = marchingSheep(s, 2, -1);
  boss.kind = 'boss';
  boss.actor = 'baler';
  assert.equal(draw(61), 'face:aghast');
  assert.equal(pony.view.scale.x, -1);
  s.pony.lastKick = { at: s.time, side: -1, grade: 'whiff', y: 0 };
  pony.kick(s, { type: 'kick', side: -1, grade: 'whiff', d: 80, y: 0 });
  draw(61);
  assert.equal(pony.view.scale.x, 1);
  draw(149);
  assert.equal(pony.view.scale.x, 1);
});
