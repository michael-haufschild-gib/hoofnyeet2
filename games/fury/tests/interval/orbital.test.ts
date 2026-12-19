import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { bitmapTexture } from '../../../../packages/render/src/index';
import { FakeBitmap } from '../../../../packages/testkit/src/index';
import type { SpecialAttack } from '../../src/sim/types/special';
import { SPECIAL_TICKS, specialReach } from '../../src/sim/combat/special';
import { Litter } from '../../src/view/arena/litter';
import { FuryArt } from '../../src/view/art';
import { Company } from '../../src/view/encores/company';
import { CastView } from '../../src/view/cast';
import { directCombat } from '../../src/view/director';
import { Acts } from '../../src/view/gear/acts';
import { laneDepth, laneRise } from '../../src/view/players/runway';
import type { Show } from '../../src/view/show';
import { contactStage } from '../support/contacts';
import { standsLayout } from '../controls/stand-fixture';
import { chargedWave, marchingSheep, playButtons } from '../combat/entrants';

function broadcast(t: TestContext) {
  const layer = new Litter().view;
  layer.position.set(175, 218);
  layer.scale.set(0.63);
  const art = new FuryArt();
  const cell = bitmapTexture(new FakeBitmap(144, 144), 'orbital');
  t.mock.method(art, 'get', () => cell);
  t.mock.method(art, 'cutout', () => cell);
  const cast = new Company(layer, art);
  const sounds: string[] = [];
  const stage = { layout: standsLayout(320, 568), shake() {} };
  const show = {
    stage,
    cues: { play: (cue: string) => sounds.push(cue) },
  } as unknown as Show;
  const blank: SpecialAttack = {
    id: 'orbital',
    atHit: 5,
    caught: [],
    startTick: 0,
  };
  const pose = (time: number, left = 0, right = 0, move = blank) => {
    const reach = specialReach('orbital', time);
    cast.pose(show, move, time, reach, left, right);
    return reach;
  };
  const joint = (name: string, parent = layer) => {
    const found = parent.getChildByLabel(name, true);
    if (!found) throw new Error('Missing ' + name);
    return found;
  };
  t.after(() => {
    layer.destroy({ children: true, context: true });
    cell.destroy(true);
    art.dispose();
  });
  const grounded = (
    lane: ReturnType<typeof joint>,
    side: number,
    reach: number,
  ) => {
    const depth = laneDepth(stage.layout.span, reach);
    const x = side * (reach - depth);
    const y = -laneRise(depth);
    aligned(
      joint('core', lane).toGlobal({ x: 100, y: 0 }),
      layer.toGlobal({ x, y: y - 34 }),
    );
    aligned(
      joint('scorch', lane).getGlobalPosition(),
      layer.toGlobal({ x, y }),
    );
  };
  return { stage, layer, cast, sounds, pose, joint, art, show, grounded };
}

type Point = { x: number; y: number };

function aligned(a: Point, b: Point) {
  assert.ok(Math.abs(a.x - b.x) < 0.001, a.x + ' vs ' + b.x);
  assert.ok(Math.abs(a.y - b.y) < 0.001, a.y + ' vs ' + b.y);
}

void test('an early contact heats only the tracking beam on the struck side before the big discharge', (t) => {
  const { pose, joint, sounds } = broadcast(t);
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
  const { layer, art, stage, pose, show: report, joint } = broadcast(t);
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
  s.meter.special = { id: 'orbital', atHit: 5, caught: [], startTick: 0 };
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

void test('the foil hat presses the moving cap with its beak while Leah pulls her hand clear in horror', (t) => {
  const { pose, stage, joint } = broadcast(t);
  for (const layout of [standsLayout(320, 568), standsLayout(1280, 720)]) {
    stage.layout = layout;
    pose(0.162);
    const cap = joint('panic button');
    const beak = joint('conspiracist');
    assert.equal(joint('sceptic').visible, true);
    assert.equal(cap.height, 66);
    assert.ok(
      beak.getGlobalPosition().y < cap.toGlobal({ x: 0, y: -74 }).y - 8,
    );
    for (const at of [0.23, 0.253, 0.274, 0.288]) {
      pose(at, 0, 1);
      const contact = cap.toGlobal({ x: 0, y: -74 });
      aligned(beak.getGlobalPosition(), contact);
      assert.equal(joint('horrified').visible, true);
      assert.ok(joint('stop').getGlobalPosition().x > contact.x + 10);
    }
    assert.equal(cap.height, 49);
  }
});

void test('every beam leaves the recoiling lens and strikes its moving bank across a rotation', (t) => {
  const { stage, pose, joint, grounded } = broadcast(t);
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
        aligned(beam.getGlobalPosition(), lens);
        grounded(lane, side, reach);
      }
    }
  }
});

void test('the third ray splits the planet before the blushing hatchling grabs the live solar panel', (t) => {
  const { pose, joint, sounds } = broadcast(t);
  pose(0.23);
  pose(0.34);
  pose(0.529);
  assert.equal(joint('angry planet').visible, true);
  assert.equal(joint('tinfoil chicken').alpha, 0);
  pose(0.53);
  const blast = joint('core', joint('cross-shot'));
  aligned(
    blast.getGlobalPosition(),
    joint('weather satellite').getGlobalPosition(),
  );
  aligned(blast.toGlobal({ x: 100, y: 0 }), joint('earth').getGlobalPosition());
  assert.equal(joint('angry planet').visible, false);
  pose(0.72);
  assert.ok(joint('west').x < -30 && joint('east').x > 30);
  const wing = joint('port array');
  for (const at of [0.78, 0.84, 0.93]) {
    for (const tap of [0, 1]) {
      pose(at, tap, 0);
      const claw = joint('guilty claw').toGlobal({ x: 0, y: 13 });
      aligned(claw, wing.toGlobal({ x: 144 * (0.82 - 0.043), y: -0.22 * 144 }));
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
  const { cast, joint, sounds, pose, layer } = broadcast(t);
  pose(0.832, 0.67, 0);
  const perched = joint('guilty claw').getGlobalPosition();
  cast.clear();
  assert.equal(joint('orbital').visible, false);
  pose(0.23);
  assert.equal(joint('red cheeks').alpha, 0);
  assert.equal(joint('west').visible, false);
  assert.equal(joint('cross-shot').visible, false);
  pose(0.832, 0.67, 0);
  aligned(joint('guilty claw').getGlobalPosition(), perched);
  assert.equal(layer.children.length, 1);
  assert.deepEqual(sounds, ['shellshock', 'peck-it', 'shellshock']);
});

void test('each ray forks into its own airborne catch through a missed draw and goes straight back to the sweep on release', (t) => {
  const { layer, joint, pose, show, grounded } = broadcast(t);
  const { s, advance, draw, cast } = contactStage(t);
  show.cast = cast;
  s.stop = 19;
  s.tally.orbitalAt = 0;
  s.tally.hits = 5;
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
        aligned(arc.toGlobal({ x: 100, y: 0 }), layer.toGlobal(point));
        assert.ok(arc.x > 40 * core.scale.x && arc.x < 50 * core.scale.x);
        assert.equal(arc.y, 0);
      } else {
        aligned(
          arc.toGlobal({ x: 100, y: 0 }),
          core.toGlobal({ x: 100, y: 0 }),
        );
      }
    }
  }
});

void test('a boss broadcast fits both wings behind the live perches and resets the next wave', (t) => {
  const { stage, layer, pose, joint, cast, grounded } = broadcast(t);
  stage.layout = standsLayout(568, 320);
  pose(0.23);
  const desk = joint('weather desk');
  const earth = joint('earth');
  const beak = joint('conspiracist');
  const cap = joint('panic button');
  const full = beak.getGlobalPosition();
  assert.equal(desk.x, 212);
  cast.clear('boss');
  for (const layout of [standsLayout(568, 320), standsLayout(320, 568)]) {
    stage.layout = layout;
    for (const time of [0.23, 0.253, 0.288]) {
      pose(time, 0, 1);
      const tip = beak.getGlobalPosition();
      aligned(tip, cap.toGlobal({ x: 0, y: -74 }));
      const point = layer.toLocal(tip);
      assert.ok(point.x > 50 && point.x < (layout.portrait ? 128 : 74));
      assert.ok(point.y < (layout.portrait ? -200 : -160));
      assert.ok(earth.x < -80 && earth.x > (layout.portrait ? -132 : -110));
      const array = joint('starboard array');
      assert.ok(array.toGlobal({ x: 120, y: 0 }).x < tip.x);
    }
    const reach = pose(0.53, 1, 0);
    const origin = joint('weather satellite').getGlobalPosition();
    for (const side of [-1, 1]) {
      const lane = joint(side === -1 ? 'left' : 'right');
      aligned(joint('core', lane).getGlobalPosition(), origin);
      grounded(lane, side, reach);
    }
    const cross = joint('core', joint('cross-shot'));
    aligned(cross.toGlobal({ x: 100, y: 0 }), earth.getGlobalPosition());
  }
  cast.clear();
  stage.layout = standsLayout(568, 320);
  pose(0.23);
  aligned(beak.getGlobalPosition(), full);
  assert.equal(desk.x, 212);
});
