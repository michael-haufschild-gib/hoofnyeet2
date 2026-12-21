import assert from 'node:assert/strict';
import test, { before, type TestContext } from 'node:test';
import { FURY_CUES, type FuryCue } from '../../src/audio/cues';
import { levelSounds } from '../../src/audio/stream';
import type { Show } from '../../src/view/show';
import { directShow } from '../../src/view/showrunner';
import { STEP } from '../../src/sim/tuning';
import { tapFury } from '../../src/sim/sim';
import { Litter } from '../../src/view/arena/litter';
import { FuryArt } from '../../src/view/art';
import { CastView } from '../../src/view/cast';
import { bossBout } from '../combat/late-cast';
import { marchingSheep } from '../combat/entrants';
import { stepOnce } from '../support/fury-bot';
import { shaderCanvas } from '../support/shader-canvas';
import { bookCompany } from '../../src/view/openers/booking';

before(() => bookCompany());

function setup(t: TestContext, stop = 39) {
  shaderCanvas(t);
  const { s } = bossBout(stop);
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
  return { s, art, actors, cast, paint, get, sounds };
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

void test('the final heel throws the last tooth out and vents both stamped magazines until the cover ends', (t) => {
  const { s, get, actors, paint, sounds } = setup(t);
  paint(220);
  s.rampart = { stage: 'push', strength: 1 };
  paint(57);
  const panel = get('armour plate');
  const split = get('fracture');
  assert.equal(split.visible, true);
  marchingSheep(s, s.time + 0.1, -1);
  tapFury(s, -1);
  paint(1);
  assert.equal(s.rampart?.stage, 'open');
  const shock = get('pressure wave');
  const vent = get('carriage');
  assert.equal(shock.visible, true);
  paint(18);
  assert.ok(vent.rotation > 0.32);
  assert.ok(panel.rotation > 1);
  assert.ok(shock.scale.y > 0.9);
  paint(48);
  assert.equal(actors.getChildByLabel('west wall', true), null);
  assert.equal(vent.destroyed, true);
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
  paint(15);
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
});

void test('duel and solo entrances keep their own props without introducing a rack', (t) => {
  for (const level of [37, 60]) {
    const { actors, paint } = setup(t, level - 1);
    paint(170);
    assert.equal(actors.getChildByLabel('magazine', true), null);
  }
});
