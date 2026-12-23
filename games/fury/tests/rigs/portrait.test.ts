import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import {
  channelAt,
  POSE_STRIDE,
  slotAt,
} from '../../../../packages/rig/src/index';
import { startRampage } from '../../src/sim/combat/slay';
import { createFury } from '../../src/sim/sim';
import { STEP } from '../../src/sim/tuning';
import { FuryArt } from '../../src/view/art';
import { PonyView } from '../../src/view/pony-view';
import { marchingSheep } from '../combat/entrants';
import { contactStage } from '../support/contacts';
import { ponyRing } from './pony-ring';
import { shoeTip } from './shoe-tip';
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
  draw(102);
  const lash = part('lid');
  assert.ok(lash.width > 0 && lash.width < 8);
  assert.ok(lash.height > 3 && lash.alpha < 0.25);
  draw(110);
  assert.equal(Math.round(lash.width), 19);
  assert.deepEqual(
    [Math.round(part('lid').height), part('pupil').visible],
    [24, false],
  );
  draw(130);
  assert.deepEqual([part('lid').visible, part('pupil').visible], [false, true]);
});

void test('a second buck turns at once and the mane resumes from its first swing even between draws', (t) => {
  const sample = (again: boolean, skip: boolean) => {
    const ring = ponyRing(t);
    const mane = ring.pony.view.getChildByLabel('mane', true);
    if (!mane) throw new Error('Missing mane');
    const advance = (tick: number) => {
      while (ring.state.step < tick) ring.step();
      if (!skip) ring.draw();
    };
    advance(11);
    ring.step('L');
    advance(18);
    if (again) ring.step('R');
    advance(19);
    ring.draw();
    const start = mane.rotation;
    const facing = ring.pony.view.scale.x;
    advance(23);
    ring.draw();
    const swept = mane.rotation;
    advance(72);
    ring.draw();
    return { start, facing, swept, end: mane.rotation };
  };
  const single = sample(false, false);
  const both = sample(true, false);
  assert.deepEqual([single.facing, both.facing], [1, -1]);
  assert.ok(Math.abs(both.start - single.start) < 0.001);
  assert.ok(both.swept > single.swept + 0.3);
  assert.equal(both.end, single.end);
  assert.deepEqual(sample(true, true), both);
});

void test('the jetpack sweeps the mane back on takeoff and releases it over the landing', (t) => {
  const { s, draw, part } = sitter(t);
  const mane = part('mane');
  const start = mane.rotation;
  s.phase = 'travel';
  draw(1);
  assert.ok(Math.abs(mane.rotation - start) < 0.04);
  draw(60);
  const flying = mane.rotation;
  assert.ok(flying > start + 0.35);
  s.phase = 'intro';
  draw(61);
  assert.ok(Math.abs(mane.rotation - flying) < 0.04);
  draw(120);
  assert.ok(mane.rotation < flying - 0.35);
});

void test('the cheek joins the moving shoulder at rest, through a high kick, the contact dodge and a change of coat', (t) => {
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
  const check = (tick: number) => {
    draw(tick);
    assert.equal(neck.visible, true);
    const x = neck.x - Math.sin(neck.rotation) * (neck.height - 8);
    const y = neck.y + Math.cos(neck.rotation) * (neck.height - 8);
    for (const i of [0, 1])
      slip = Math.max(slip, Math.abs(at(h, i, x, y) - at(b, i, 39, 9)));
  };
  check(0);
  for (const side of [-1, 1] as const) {
    s.stop += 3;
    s.pony.aim = side;
    const start = s.step;
    pony.kick(s, { type: 'kick', side, grade: 'perfect', d: 103, y: 74 });
    pony.strike(side, side * 104, -115, s.time);
    for (let tick = 0; tick < 35; tick += 2) check(start + tick);
  }
  const rest = s.step + 120;
  for (const tick of [0, 16, 56, 94]) check(rest + tick);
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
  assert.equal(draw(46), 'face:smirk');
  const whiskers = part('moustache');
  assert.equal(whiskers.visible, true);
  assert.ok(whiskers.y > 24);
  draw(52);
  assert.ok(whiskers.y > 8 && whiskers.y < 11);
  assert.ok(Math.abs(whiskers.rotation) < 0.02);
  assert.equal(draw(64), 'face:smirk');
  assert.equal(whiskers.x, 24);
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
  const tongue = part('tongue');
  assert.ok(Math.abs(angle - tongue.rotation) > 0.11);
  const reach = tongue.width;
  assert.equal(draw(241), 'face:roar');
  assert.ok(tongue.visible && tongue.width < reach / 2 && tongue.y < 10);
  draw(242);
  assert.equal(tongue.visible, false);
});

void test('the Rampage lenses rock while the hooked arm stays tucked under the bridle stud', (t) => {
  const { s, part, draw } = sitter(t);
  startRampage(s, 7);
  const shades = part('spectacles');
  const fringe = part('fringe');
  const heights: number[] = [];
  for (let i = 1; i <= 52; i++) {
    assert.equal(draw(i), 'face:shades');
    const box = shades.getLocalBounds();
    const point = (u: number, v: number) =>
      fringe.toLocal(
        { x: box.minX + box.width * u, y: box.minY + box.height * v },
        shades,
      );
    const hook = point(0.08, 0.55);
    const rim = point(0.79, 0.46);
    assert.ok(Math.hypot(hook.x + 5, hook.y + 5) < 0.5, 'loose arm at ' + i);
    heights.push(rim.y);
  }
  const travel = Math.max(...heights) - Math.min(...heights);
  assert.ok(travel > 1.5 && travel < 2);
});

void test('the bubble recoil and diva vibrato settle into the victory grin on the original frame', (t) => {
  for (const [stop, end, reaction] of [
    [4, 123, 'face:aghast'],
    [9, 153, 'face:roar'],
  ] as const) {
    const { s, draw, pony } = sitter(t);
    s.stop = stop;
    s.phase = 'clear';
    const nod = channelAt(pony.rig, 'head', 'rotate');
    for (let step = 1; step < end - 1; step++) draw(step);
    assert.equal(draw(end - 1), reaction);
    const last = pony.pose.local[nod] ?? 0;
    assert.equal(draw(end), 'face:grin');
    assert.ok(Math.abs((pony.pose.local[nod] ?? 0) - last) < 0.01);
  }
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

void test('a wrung elephant squashes under the eyes, settles on the lip and launches from the same point after a turn', (t) => {
  for (const side of [-1, 1] as const) {
    const { s, pony, part, draw } = sitter(t);
    s.pony.aim = side === 1 ? -1 : 1;
    pony.hurt(s, { type: 'hurt', uid: 7, side, actor: 'propeller', hearts: 2 });
    assert.equal(draw(0), 'face:singed');
    const guest = part('mouthful');
    assert.deepEqual(
      [guest.x, guest.y, Math.round(guest.height)],
      [17, 20, 51],
    );
    draw(6);
    assert.ok(guest.rotation > 0.72);
    assert.equal(draw(32), 'face:spiral');
    draw(56);
    assert.deepEqual([guest.x, guest.y, guest.height], [26, 18, 40]);
    assert.ok(guest.y - guest.height / 2 > -4.6);
    draw(408);
    assert.equal(guest.visible, true);
    s.pony.aim = side;
    s.pony.lastKick = { at: s.time, side, grade: 'good', y: 0 };
    pony.kick(s, { type: 'kick', side, grade: 'good', d: 106, y: 0 });
    assert.equal(draw(408), 'face:purse');
    const shot = part('spitball');
    const lip = guest.toGlobal({ x: 0, y: 0 });
    const start = shot.toGlobal({ x: 0, y: 0 });
    assert.deepEqual(
      [guest.visible, shot.visible, pony.view.scale.x],
      [false, true, -side],
    );
    assert.ok(Math.hypot(lip.x - start.x, lip.y - start.y) < 1e-5);
  }
});

void test('an egg, stamp, plunger or goose sticks through an excused tap and lands on the first victim inside six ticks', (t) => {
  for (const guest of ['panicEgg', 'stamp', 'plunger', 'goose'] as const) {
    const { pony, s, cast, advance, draw } = contactStage(t);
    marchingSheep(s, -0.32, -1).actor = guest;
    draw();
    const hurt = advance().find((ev) => ev.type === 'hurt');
    assert.ok(hurt && hurt.actor === guest);
    pony.hurt(s, hurt);
    draw();
    const stuck = pony.view.getChildByLabel('mouthful', true);
    if (guest === 'stamp' || guest === 'plunger')
      assert.equal(stuck?.rotation, 1.47);
    const free = advance('L').find((ev) => ev.type === 'kick');
    draw();
    assert.equal(free?.grade, 'good');
    assert.equal(free?.d, 0);
    assert.equal(stuck?.visible, true);
    const sheep = marchingSheep(s, s.time + STEP, 1);
    draw();
    advance('R');
    for (let tick = 0; tick < 6; tick++) advance();
    draw();
    const spit = pony.view.getChildByLabel('spitball', true);
    const mark = cast.where(sheep.uid);
    const heel = cast.blows.point(sheep.uid);
    if (!spit || !mark || !heel) throw new Error('Lost contact');
    assert.equal(stuck?.visible, false);
    assert.equal(spit.visible, true);
    assert.ok(Math.abs(shoeTip(pony, 1).x - heel.x) < 1e-6);
    assert.ok(Math.abs(spit.x * pony.view.scale.x - mark.x) < 1e-6);
    pony.vanish(true);
    assert.equal(spit.visible, false);
  }
});
