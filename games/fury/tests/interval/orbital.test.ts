import assert from 'node:assert/strict';
import test from 'node:test';
import { SPECIAL_TICKS } from '../../src/sim/combat/special';
import { Litter } from '../../src/view/arena/litter';
import { CastView } from '../../src/view/cast';
import { directCombat } from '../../src/view/director';
import { Acts } from '../../src/view/gear/acts';
import type { Show } from '../../src/view/show';
import { contactStage } from '../support/contacts';
import { standsLayout } from '../controls/stand-fixture';
import { chargedWave, marchingSheep, playButtons } from '../combat/entrants';

import { orbitalBroadcast, alignedOrbit } from './laser-rig';

void test('an early contact heats only the tracking beam on the struck side before the big discharge', (t) => {
  const { pose, joint, sounds } = orbitalBroadcast(t);
  pose(0.08, 1, 0);
  const left = joint('left');
  const right = joint('right');
  assert.equal(joint('ray', left).visible, true);
  assert.equal(joint('charge', left).visible, true);
  assert.equal(joint('charge', right).visible, false);
  assert.ok(joint('core', left).scale.y > 0.65);
  assert.ok(joint('core', right).scale.y < 0.25);
  assert.equal(joint('cross-shot').visible, false);
  assert.deepEqual(sounds, []);
});

void test('a beam on a bent phone lane throws shrapnel and its cry from the flesh on screen', (t) => {
  const { layer, art, stage, pose, show: report, joint } = orbitalBroadcast(t);
  const floor = new Litter().view;
  const fx = new Litter().view;
  const cast = new CastView(layer, floor, art);
  const extras = new Acts(fx);
  t.after(() => {
    extras.clear();
    cast.clear();
    fx.destroy({ children: true });
    floor.destroy({ children: true });
  });
  const s = chargedWave();
  const e = marchingSheep(s, 3, 1);
  e.path = { type: 'hold', d: 324 };
  s.meter.special = { id: 'orbital', atHit: 20, caught: [], startTick: 0 };
  const words: number[] = [];
  const show = {
    stage,
    cast,
    art,
    extras,
    roll: () => 0.5,
    popups: { show: (_: string, x: number) => words.push(x) },
  } as unknown as Show;
  for (let i = 0; i < 124; i++) {
    const hit = playButtons(s).find((ev) => ev.type === 'hit');
    if (hit) {
      assert.equal(hit.x, 324);
      directCombat(show, s, hit);
      break;
    }
    cast.update(s, s.time, 1 / 120, stage.layout.span);
  }
  const point = cast.blows.point(e.uid);
  assert.ok(point && point.x < stage.layout.span && point.y < -40);
  assert.deepEqual(words, [stage.layout.cx + stage.layout.zoom * point.x]);
  assert.equal(fx.children[0]?.x, point.x);
  assert.equal(fx.children[0]?.y, point.y);
  report.cast = cast;
  pose(s.step / SPECIAL_TICKS.orbital, 0, 1, s.meter.special);
  const ray = joint('ray', joint('right', joint('orbital')));
  assert.equal(ray.children[1]?.x, 0);
  assert.equal(ray.children[1]?.rotation, 0);
});

void test('Avi raises a gloved fist, bottoms out the switch, loses his hat in the blast and salutes the hatchling', (t) => {
  const { pose, stage, joint } = orbitalBroadcast(t);
  for (const layout of [standsLayout(320, 568), standsLayout(1280, 720)]) {
    stage.layout = layout;
    pose(0.13);
    const cap = joint('panic button');
    const fist = joint('knuckles');
    assert.equal(joint('target acquired').visible, true);
    assert.equal(cap.height, 72);
    assert.ok(
      fist.getGlobalPosition().y < cap.toGlobal({ x: 0, y: -81 }).y - 20,
    );
    for (const at of [0.23, 0.253, 0.274, 0.288]) {
      pose(at, 0, 1);
      const contact = cap.toGlobal({ x: 0, y: -81 });
      alignedOrbit(fist.getGlobalPosition(), contact);
      assert.equal(joint('fire at will').visible, true);
      assert.equal(joint('all clear').visible, false);
    }
    assert.equal(cap.height, 50);
    pose(0.53);
    assert.equal(joint('blast face').visible, true);
    for (const time of [0.13, 0.385, 0.53]) {
      pose(time);
      assert.ok(
        joint('Avi').getGlobalPosition().x - fist.getGlobalPosition().x >
          38 * joint('weather desk').scale.x * 0.63,
      );
    }
    assert.ok(joint('flight hat').y < -30);
    assert.ok(
      fist.getGlobalPosition().y < cap.toGlobal({ x: 0, y: -81 }).y - 6,
    );
    pose(0.78);
    assert.equal(fist.visible, false);
    assert.equal(joint('all clear').visible, true);
    assert.equal(joint('fire at will').visible, true);
  }
});

void test('every beam leaves the recoiling lens and strikes its moving bank across a rotation', (t) => {
  const { stage, pose, joint, grounded } = orbitalBroadcast(t);
  for (const layout of [
    standsLayout(320, 568),
    standsLayout(568, 320),
    standsLayout(1280, 720),
  ]) {
    stage.layout = layout;
    for (const at of [0.34, 0.419, 0.53, 0.613, 0.722, 0.867, 0.961]) {
      const reach = pose(at, 0.95, 0.21);
      const lens = joint('weather satellite').getGlobalPosition();
      for (const side of [-1, 1]) {
        const lane = joint(side === -1 ? 'left' : 'right');
        const beam = joint('core', lane);
        assert.equal(joint('ray', lane).visible, true);
        alignedOrbit(beam.getGlobalPosition(), lens);
        grounded(lane, side, reach);
      }
    }
  }
});

void test('the third ray splits the planet before the blushing hatchling grabs the live solar panel', (t) => {
  const { pose, joint, sounds } = orbitalBroadcast(t);
  pose(0.23);
  pose(0.34);
  pose(0.529);
  assert.equal(joint('angry planet').visible, true);
  assert.equal(joint('tinfoil chicken').alpha, 0);
  pose(0.53);
  const blast = joint('core', joint('cross-shot'));
  alignedOrbit(
    blast.getGlobalPosition(),
    joint('weather satellite').getGlobalPosition(),
  );
  alignedOrbit(
    blast.toGlobal({ x: 100, y: 0 }),
    joint('earth').getGlobalPosition(),
  );
  assert.equal(joint('angry planet').visible, false);
  pose(0.72);
  assert.ok(joint('west').x < -30 && joint('east').x > 30);
  const wing = joint('port array');
  for (const at of [0.78, 0.84, 0.93]) {
    for (const tap of [0, 1]) {
      pose(at, tap, 0);
      const claw = joint('guilty claw').toGlobal({ x: 0, y: 13 });
      const eye = joint('conspiracist').toGlobal({ x: 30, y: -4 });
      assert.ok(eye.y > claw.y + 12);
      alignedOrbit(
        claw,
        wing.toGlobal({ x: 144 * (0.88 - 0.08), y: (0.72 - 0.43) * 144 }),
      );
    }
  }
  assert.equal(joint('red cheeks').alpha, 1);
  assert.deepEqual(sounds, [
    'peck-it',
    'forecast',
    'world-cracks',
    'shellshock',
  ]);
});

void test('an orbital catch-up skips stale cues and the next cast restores its live contact without growing the stage', (t) => {
  const { cast, joint, sounds, pose, layer } = orbitalBroadcast(t);
  pose(0.832, 0.67, 0);
  const perched = joint('guilty claw').getGlobalPosition();
  cast.clear();
  assert.equal(joint('orbital').visible, false);
  pose(0.23);
  assert.equal(joint('red cheeks').alpha, 0);
  assert.equal(joint('west').visible, false);
  assert.equal(joint('cross-shot').visible, false);
  pose(0.832, 0.67, 0);
  alignedOrbit(joint('guilty claw').getGlobalPosition(), perched);
  assert.equal(layer.children.length, 1);
  assert.deepEqual(sounds, ['shellshock', 'peck-it', 'shellshock']);
});

void test('each ray forks into its own airborne catch through a missed draw and goes straight back to the sweep on release', (t) => {
  const { layer, joint, pose, show, grounded } = orbitalBroadcast(t);
  const { s, advance, draw, cast } = contactStage(t);
  show.cast = cast;
  s.stop = 19;
  s.tally.orbitalAt = 0;
  s.tally.hits = 20;
  pose(0);
  const shots = ([-1, 1] as const).map((side) => {
    const shot = marchingSheep(s, 1.4, side);
    shot.path = { type: 'lob', span: 1.4, apex: 175 };
    shot.actor = 'tomato';
    shot.kind = 'shot';
    const lane = joint(side < 0 ? 'left' : 'right', joint('orbital'));
    const core = joint('core', lane);
    const ray = joint('ray', lane);
    const arc = ray.children[1];
    if (!arc) throw new Error('Missing tracking arc');
    return { shot, lane, core, arc, ray };
  });
  draw(290);
  advance('S');
  const move = s.meter.special;
  assert.equal(move?.id, 'orbital');
  if (!move) throw new Error('Missing launch');
  for (let i = 0; i < 80; i++) advance();
  draw(290);
  for (let i = 0; i < 12; i++) advance();
  assert.equal(move.caught.length, 2);
  for (const age of [92, 96, 100]) {
    while (s.step < age + 1) advance();
    draw(290);
    const reach = pose(age / SPECIAL_TICKS.orbital, 1, 1, move);
    for (const { shot, lane, arc, core, ray } of shots) {
      grounded(lane, shot.side, reach);
      assert.equal(ray.children.length, 3);
      assert.equal(arc.parent, ray);
      if (age < 100) {
        const point = cast.blows.point(shot.uid);
        if (!point) throw new Error('Missing airborne contact');
        alignedOrbit(arc.toGlobal({ x: 100, y: 0 }), layer.toGlobal(point));
        assert.ok(arc.x > 40 * core.scale.x && arc.x < 50 * core.scale.x);
        assert.equal(arc.y, 0);
      } else {
        alignedOrbit(
          arc.toGlobal({ x: 100, y: 0 }),
          core.toGlobal({ x: 100, y: 0 }),
        );
      }
    }
  }
});

void test('the laser stays in the sky in front of airborne debris while the rays stay behind Buttercup on all five layouts', (t) => {
  const { stage, layer, pose, joint, cast, grounded, front } = orbitalBroadcast(
    t,
    true,
  );
  if (!front) assert.fail('Missing sky');
  for (const phase of ['wave', 'boss'] as const) {
    cast.clear(phase);
    for (const layout of [
      standsLayout(320, 480),
      standsLayout(320, 568),
      standsLayout(390, 844),
      standsLayout(568, 320),
      standsLayout(1280, 720),
    ]) {
      stage.layout = layout;
      for (const at of [0.23, 0.253, 0.288, 0.34, 0.53, 0.72, 0.82]) {
        const reach = pose(at, 0, 1);
        const command = joint('flight crew');
        assert.equal(command.parent, front);
        assert.equal(command.visible, true);
        const lens = joint('weather satellite').getGlobalPosition();
        const seal = joint('Star of David').getGlobalPosition();
        const eyes = joint('Avi').getGlobalPosition();
        const mark = layer.toLocal(seal);
        assert.ok(mark.y < -230, 'emblem ' + mark.y);
        assert.ok(
          layer.toLocal(lens).y < -200,
          'lens ' + layer.toLocal(lens).y,
        );
        assert.ok(layer.toLocal(eyes).x > 128 && layer.toLocal(eyes).y < -163);
        assert.ok(joint('Star of David').width >= 33);
        if (at <= 0.288)
          alignedOrbit(
            joint('knuckles').getGlobalPosition(),
            joint('panic button').toGlobal({ x: 0, y: -81 }),
          );
        if (at < 0.34) continue;
        for (const side of [-1, 1]) {
          const lane = joint(side === -1 ? 'left' : 'right');
          assert.equal(lane.parent, joint('orbital'));
          alignedOrbit(joint('core', lane).getGlobalPosition(), lens);
          grounded(lane, side, reach);
        }
      }
    }
    cast.clear();
    assert.equal(joint('flight crew').visible, false);
    assert.equal(front.children.length, 1);
  }
});
