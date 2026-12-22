import assert from 'node:assert/strict';
import test, { before, type TestContext } from 'node:test';
import { FURY_CUES, type FuryCue } from '../../src/audio/cues';
import { levelSounds } from '../../src/audio/stream';
import type { Show } from '../../src/view/show';
import { directShow } from '../../src/view/showrunner';
import { fitLayout } from '../../src/view/stage';
import { wound } from '../../src/sim/combat/blast';
import { STEP } from '../../src/sim/tuning';
import { tapFury } from '../../src/sim/sim';
import { Litter } from '../../src/view/arena/litter';
import { FuryArt } from '../../src/view/art';
import { CastView } from '../../src/view/cast';
import { bossBout } from '../combat/late-cast';
import { marchingSheep } from '../combat/entrants';
import { knockoutScreen } from '../interval/knockout';
import { stepOnce } from '../support/fury-bot';
import { shaderCanvas } from '../support/shader-canvas';
import { bookCompany } from '../../src/view/openers/booking';

before(() => bookCompany());

function setup(t: TestContext, stop = 39) {
  shaderCanvas(t);
  const { s, host } = bossBout(stop);
  const art = new FuryArt();
  const floor = new Litter().view;
  const actors = new Litter().view;
  actors.sortableChildren = true;
  const cast = new CastView(actors, floor, art);
  const sounds: FuryCue[] = [];
  const noop = () => {};
  const show = {
    cues: { play: (cue: FuryCue) => sounds.push(cue) },
    banner: { show: noop },
    stage: { shake: noop },
    arena: { crowd: { rave: noop } },
  } as unknown as Show;
  s.pony.invuln = s.time + 30;
  t.after(() => {
    cast.clear();
    actors.destroy({ children: true, context: true });
    floor.destroy({ children: true, context: true });
    art.dispose();
  });
  function paint(ticks: number, span = 290) {
    for (let i = 0; i < ticks; i++) {
      for (const ev of stepOnce(s)) {
        if (ev.type === 'shot') cast.fire(s, ev.owner, ev.uid);
        if (ev.type === 'rampart') directShow(show, s, ev);
      }
    }
    cast.update(s, s.time, ticks * STEP, span);
    actors.sortChildren();
  }
  function get(label: string) {
    const part = actors.getChildByLabel(label, true);
    if (!part) assert.fail('missing ' + label);
    return part;
  }
  paint(0);
  return { s, host, art, actors, cast, paint, get, sounds };
}

void test('both halves roll in from outside, fit a phone while charging, and leave the strike line clear when turned sideways', (t) => {
  const { s, cast, get, actors, paint } = setup(t, 99);
  const west = get('west wall');
  const east = get('east wall');
  const origin = { x: 0, y: 0 };
  assert.ok(west.toGlobal(origin).x < -290);
  assert.ok(east.toGlobal(origin).x > 290);
  paint(120);
  assert.equal(actors.getChildrenByLabel('armour plate', true).length, 8);
  assert.equal(actors.getChildrenByLabel('rivet', true).length, 32);
  const left = west.toGlobal(origin).x;
  assert.ok(Math.abs(left + 165) < 0.01);
  const edge = east.toGlobal({ x: 164, y: 0 }).x;
  assert.ok(edge > 260 && edge < 278);
  const fuse = get('fuse');
  assert.equal(fuse.scale.x, 1);
  paint(240, 417);
  assert.ok(Math.abs(fuse.scale.x - 0.5) < 0.001);
  assert.ok(Math.abs(east.toGlobal(origin).x - 155) < 0.01);
  assert.ok(east.toGlobal({ x: -10, y: 0 }).x > 135);
  const held = west.toGlobal(origin);
  paint(0, 417);
  assert.deepEqual(west.toGlobal(origin), held);
  assert.equal(s.rampart?.stage, 'push');
  cast.clear();
  assert.equal(actors.getChildByLabel('armour plate', true), null);
});

function kickRack(
  t: TestContext,
  width: number,
  height: number,
  stride: number,
) {
  const { zoom, span } = fitLayout(knockoutScreen(width, height));
  const { s, get, paint } = setup(t, 199);
  paint(140, span);
  const probes = [get('west wall'), get('east wall')].map((wall) => {
    const plate = wall.getChildrenByLabel('armour plate').at(-1);
    if (!plate) assert.fail('missing front tooth');
    // Track the pointed corner of the short fourth tooth separately from its hinge.
    const edge = () => Math.abs(plate.toGlobal({ x: 11, y: -46 }).x) * zoom;
    const foot = () => Math.abs(plate.toGlobal({ x: 0, y: 0 }).x) * zoom;
    const ready = edge();
    const hinge = foot();
    return (elapsed: number) => {
      const travel = edge() - ready;
      const fold = travel - (foot() - hinge);
      if (elapsed === 0) assert.ok(travel > 5);
      if (elapsed === 8) {
        assert.ok(travel > 9, wall.label + ' travel ' + travel);
        assert.ok(fold > 3.5, wall.label + ' fold ' + fold);
      }
      if (elapsed === 16) assert.ok(travel > 4.75);
      if (elapsed === 32) assert.ok(Math.abs(travel) < 1.5);
      return Math.round(travel * 100) / 100;
    };
  });
  const poses: number[][] = [];
  marchingSheep(s, s.time + 0.12, -1);
  tapFury(s, -1);
  for (let age = 0; age <= 32; age += stride) {
    paint(age === 0 ? 1 : stride, span);
    assert.deepEqual(s.rampart, { stage: 'push', strength: 15 });
    if (age % 8 === 0) poses.push(probes.map((probe) => probe(age)));
  }
  return poses;
}

void test('one real kick folds both rows of teeth back for three distinct frames even at 15 Hz on a phone', (t) => {
  assert.deepEqual(kickRack(t, 320, 568, 8), kickRack(t, 320, 568, 2));
  assert.deepEqual(kickRack(t, 568, 320, 8), kickRack(t, 568, 320, 2));
});

void test('opposite kicks eight ticks apart catch the same hinge mid-swing without snapping it upright on a redraw', (t) => {
  const { s, get, paint } = setup(t, 199);
  const tooth = get('armour plate');
  paint(140);
  marchingSheep(s, s.time + 0.12, -1);
  tapFury(s, -1);
  paint(1);
  paint(7);
  const first = tooth.rotation;
  assert.ok(first > 0.1);
  marchingSheep(s, s.time + 0.12, 1);
  tapFury(s, 1);
  paint(1);
  assert.deepEqual(s.rampart, { stage: 'push', strength: 14 });
  const caught = tooth.rotation;
  assert.ok(Math.abs(caught - first) < 0.02);
  paint(0, 417);
  assert.equal(tooth.rotation, caught);
  paint(8, 417);
  assert.ok(tooth.rotation > 0.1);
});

void test('the phone wall unfolds separately from the bosses and throws shavings from the struck end only', (t) => {
  const { s, get, paint } = setup(t, 199);
  const { zoom } = fitLayout(knockoutScreen(320, 568));
  const west = get('west wall');
  const east = get('east wall');
  const ram = west.getChildByLabel('spring ram');
  const left = west.getChildByLabel('sparks');
  const right = east.getChildByLabel('sparks');
  if (!ram || !left || !right) assert.fail('missing striker');
  const crown = { x: 0, y: -82 };
  paint(68);
  assert.ok(ram.rotation > 1.25);
  paint(72);
  const ready = ram.toGlobal(crown);
  assert.ok(Math.abs(ready.x) > 135);
  assert.ok((ram.toGlobal({ x: 0, y: 0 }).y - ready.y) * zoom > 36);
  assert.equal(left.visible, false);
  marchingSheep(s, s.time + 0.12, -1);
  tapFury(s, -1);
  paint(1);
  paint(8);
  assert.ok((ready.x - ram.toGlobal(crown).x) * zoom > 18);
  assert.equal(left.visible, true);
  assert.equal(right.visible, false);
  paint(24);
  assert.equal(left.visible, false);
  marchingSheep(s, s.time + 0.12, 1);
  tapFury(s, 1);
  paint(8);
  assert.equal(right.visible, true);
  assert.equal(left.visible, false);
});

void test('a whiff and a deflected gadget leave the teeth leaning into the charge and clear of the strike lane', (t) => {
  const { s, host, get, paint } = setup(t);
  paint(140);
  const rack = get('west wall');
  const tooth = rack.getChildrenByLabel('armour plate').at(-1);
  if (!tooth) assert.fail('missing third tooth');
  const armed = tooth.rotation;
  wound(s, host, 1, 'gadget', 'perfect');
  assert.deepEqual(s.events.at(-1), { type: 'clang', uid: host.uid });
  tapFury(s, 1);
  paint(8);
  assert.equal(s.pony.lastKick.grade, 'whiff');
  assert.deepEqual(s.rampart, { stage: 'push', strength: 12 });
  assert.ok(Math.abs(tooth.rotation - armed) < 0.01);
  assert.equal(get('sparks').visible, false);
  paint(451, 417);
  assert.ok(tooth.rotation < armed - 0.1);
  const lip = { x: -17, y: -34 };
  const held = tooth.toGlobal(lip);
  assert.ok(held.x < -137);
  paint(0, 290);
  assert.ok(tooth.toGlobal(lip).x < -137);
  paint(0, 417);
  assert.deepEqual(tooth.toGlobal(lip), held);
});

void test('the final heel throws the last tooth out and vents both stamped magazines until the cover ends', (t) => {
  const { s, get, actors, paint, sounds } = setup(t);
  paint(220);
  s.rampart = { stage: 'push', strength: 1 };
  paint(57);
  const panel = get('armour plate');
  const charged = panel.rotation;
  const split = get('fracture');
  assert.equal(split.visible, true);
  marchingSheep(s, s.time + 0.1, -1);
  tapFury(s, -1);
  paint(1);
  assert.equal(s.rampart?.stage, 'open');
  assert.equal(panel.rotation, charged);
  const shock = get('pressure wave');
  const vent = get('carriage');
  assert.equal(shock.visible, true);
  paint(18);
  assert.ok(vent.rotation > 0.32);
  assert.ok(panel.rotation > 1);
  assert.ok(shock.scale.y > 0.9);
  const ram = get('spring ram');
  assert.ok(ram.rotation > 1.1);
  assert.ok(ram.alpha > 0.95);
  paint(26);
  assert.ok(ram.rotation > Math.PI && ram.alpha > 0.95);
  const hinge = ram.toGlobal({ x: 0, y: 0 });
  assert.ok(hinge.y < -40 && Math.abs(hinge.x) > 180);
  paint(22);
  assert.equal(actors.getChildByLabel('west wall', true), null);
  assert.equal(vent.destroyed, true);
  assert.equal(ram.destroyed, true);
  assert.deepEqual(sounds, ['train-wreck']);
});

void test('the remaining steel folds toward the real loaded round, whose helmet leaves with that same shot', (t) => {
  const { s, cast, get, actors, paint, sounds } = setup(t);
  paint(599);
  assert.deepEqual(sounds, []);
  paint(1);
  assert.deepEqual(sounds, ['crunch-bones']);
  assert.equal(FURY_CUES.named['crunch-bones'].sound, 'boneclatter');
  assert.ok(levelSounds(s).includes('boneclatter'));
  assert.deepEqual(s.rampart, { stage: 'load', shells: 3 });
  const rack = get('west wall');
  const jaws = rack.getChildrenByLabel('armour plate', true);
  const tooth = jaws[2];
  if (!tooth) assert.fail('missing inner tooth');
  const y = tooth.y;
  paint(100);
  if (s.rampart?.stage !== 'load') assert.fail('missing magazine');
  const uid = s.rampart.owner;
  if (uid === undefined) assert.fail('unassigned barrel');
  const body = cast.headliner(uid);
  if (!body) assert.fail('missing thrower');
  const hand = body.getChildByLabel('loaded');
  if (!hand) assert.fail('missing round');
  assert.ok(body.getChildIndex(hand) > body.getChildIndex(rack));
  assert.ok(tooth.y < y - 15);
  assert.ok(tooth.alpha > 0.95);
  assert.equal(tooth.tint, 0xffffff);
  paint(8);
  assert.ok(tooth.alpha > 0.8);
  const lip = hand.toGlobal({ x: 0, y: 0 });
  const raised = tooth.toGlobal({ x: 0, y: 0 });
  assert.ok(Math.abs(raised.x - lip.x) < 6);
  assert.ok(raised.y < lip.y - 8);
  paint(7);
  assert.equal(hand.visible, true);
  assert.ok(tooth.alpha < 0.01);
  const muzzle = hand.toGlobal({ x: 0, y: 0 });
  const helmet = actors
    .getChildrenByLabel('tin helmet')
    .find((piece) => Math.abs(piece.x - muzzle.x) < 18 && piece.y < muzzle.y);
  if (!helmet) assert.fail('missing loaded helmet');
  assert.ok(helmet.zIndex > body.zIndex);
  paint(1);
  assert.equal(hand.visible, false);
  const shot = s.enemies.find(
    (e) => e.owner === uid && e.hard && e.actor === 'cornEye',
  );
  if (!shot) assert.fail('no surviving plate launched');
  const thrown = cast.where(shot.uid);
  if (!thrown) assert.fail('missing flight');
  assert.ok(helmet.zIndex > body.zIndex + 1);
  assert.equal(helmet.parent, actors);
  assert.ok(Math.abs(helmet.x - thrown.x) < 44);
  assert.deepEqual(sounds, ['crunch-bones']);
  assert.equal(tooth.visible, false);
  assert.ok(Math.abs(rack.toGlobal({ x: 0, y: 0 }).x + 145) < 0.01);
});

void test('when both bosses pitch on a phone only the loaded ram extends to meet its own moving round', (t) => {
  const { s, cast, get, paint } = setup(t, 199);
  const left = get('west wall').getChildByLabel('spring ram');
  const right = get('east wall').getChildByLabel('spring ram');
  if (!left || !right) assert.fail('missing pair of rams');
  paint(600);
  if (s.rampart?.stage !== 'load') assert.fail('missing loaded wall');
  assert.deepEqual(s.rampart, { stage: 'load', shells: 4 });
  paint(60);
  assert.ok(left.rotation > 1);
  assert.equal(left.rotation, right.rotation);
  for (let i = 0; i < 120 && s.rampart.owner === undefined; i++) paint(1);
  const owner = s.rampart.owner;
  if (owner === undefined) assert.fail('no chamber took a plate');
  const hand = cast.headliner(owner)?.getChildByLabel('loaded');
  if (!hand) assert.fail('missing round');
  paint(13);
  const lip = hand.toGlobal({ x: 0, y: 0 });
  const head = left.toGlobal({ x: 0, y: -82 });
  assert.ok(Math.hypot(lip.x - head.x, lip.y - head.y) < 22);
  assert.ok(left.scale.y > 1.25);
  assert.ok(right.rotation > 1);
  assert.equal(right.scale.y, 1);
  assert.equal(get('pressure wave').visible, false);
  paint(0, 417);
  paint(0, 290);
  assert.deepEqual(left.toGlobal({ x: 0, y: -82 }), head);
  paint(20);
  const ready = left.toGlobal({ x: 0, y: -82 });
  const aim = hand.toGlobal({ x: 0, y: 0 });
  assert.ok(Math.hypot(aim.x - ready.x, aim.y - ready.y) < 22);
  paint(2);
  const rounds = s.enemies.filter(
    (e) => e.kind === 'shot' && e.born === s.time,
  );
  assert.equal(rounds.length, 2);
  assert.deepEqual(
    rounds.filter((e) => e.hard).map((e) => e.owner),
    [owner],
  );
  paint(16);
  assert.ok((get('west wall').getChildByLabel('magazine', true)?.x ?? 0) > 155);
  assert.equal(get('east wall').getChildByLabel('magazine', true)?.x, 131);
});

void test('duel and solo entrances keep their own props without introducing a rack', (t) => {
  for (const level of [37, 60]) {
    const { actors, paint } = setup(t, level - 1);
    paint(170);
    assert.equal(actors.getChildByLabel('magazine', true), null);
  }
});
