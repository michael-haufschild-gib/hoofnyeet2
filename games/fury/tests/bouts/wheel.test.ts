import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { kickable } from '../../src/sim/combat/kick';
import { tapFury } from '../../src/sim/sim';
import { specialCost } from '../../src/sim/types/special';
import type { Side } from '../../src/sim/types/types';
import { FuryArt } from '../../src/view/art';
import { headlinerRoom } from '../../src/view/headliners/dais';
import { Headliner } from '../../src/view/headliners/headliner';
import { CastingOffice } from '../../src/view/openers/bout/company';
import { CheeseProps } from '../../src/view/openers/bout/wheel-art';
import { fitLayout } from '../../src/view/stage';
import { playButtons } from '../combat/entrants';
import { bossBout } from '../combat/late-cast';
import { findPerformer } from '../headliners/rehearsal';
import { knockoutScreen } from '../interval/knockout';
import { shoeTip } from '../rigs/shoe-tip';
import { contactStage } from '../support/contacts';
import { stepOnce } from '../support/fury-bot';
import { shaderCanvas } from '../support/shader-canvas';

function cheese(t: TestContext, side: Side, stop = 7) {
  shaderCanvas(t);
  const { s, host } = bossBout(stop, side === 1 ? 11 : 15);
  assert.equal(host.side, side);
  const bout = host.bout;
  if (bout?.kind !== 'wheel') assert.fail('No rolling wheel');
  const art = new FuryArt();
  const office = new CastingOffice();
  const ticket = office.cast(art, s, host);
  const actor = ticket.player;
  if (!(actor instanceof Headliner)) assert.fail('Missing chef');
  t.after(() => {
    actor.dispose();
    ticket.shadow.destroy();
    office.shade.destroy();
    art.dispose();
  });
  const find = (label: string) => findPerformer(actor.view, label);
  const stage = find('cheese press');
  const hub = find('cheese axle');
  const rim = find('rolling rind');
  const lid = find('sesame crown');
  const chock = find('butter chock');
  const draw = (w = 320, h = 568) => {
    const layout = fitLayout(
      knockoutScreen(w, h),
      w > 900 ? 'desktop' : 'mobile',
    );
    ticket.place(s, host, s.time, layout.span, false, headlinerRoom(layout));
    return layout;
  };
  const until = (ok: () => boolean) => {
    for (let i = 0; i < 520 && !ok(); i++) stepOnce(s);
    assert.ok(ok(), 'Missing cue at tick ' + s.step);
  };
  const kick = () => {
    until(() => s.pony.locks[side] <= s.time && kickable(s, host, side));
    draw();
    tapFury(s, side);
    const events = stepOnce(s);
    assert.ok(events.some((ev) => ev.type === 'hit' && ev.uid === host.uid));
    draw();
  };
  draw();
  assert.equal(stage.visible, false);
  until(() => host.path.type === 'lunge');
  draw();
  assert.equal(stage.visible, true);
  assert.equal(chock.visible, true);
  return {
    s,
    host,
    bout,
    actor,
    stage,
    hub,
    rim,
    chock,
    lid,
    draw,
    until,
    kick,
  };
}

function sampled(scene: ReturnType<typeof cheese>, w = 320, h = 568) {
  const { hub, actor, rim } = scene;
  const layout = scene.draw(w, h);
  const radius = rim.getLocalBounds().maxX;
  assert.equal(radius, 68);
  const floor = hub.toGlobal({ x: 0, y: radius });
  const tip = hub.toGlobal({ x: radius, y: 0 });
  const point = actor.view.toGlobal(actor.contact);
  assert.ok(Math.abs(floor.y) < 0.001);
  assert.ok(Math.hypot(tip.x - point.x, tip.y - point.y) < 0.001);
  assert.ok(Math.abs(tip.x) < layout.span);
  assert.ok(layout.ground + floor.y * layout.zoom < layout.pads.L.y);
  return {
    x: floor.x,
    y: tip.y,
    spin: rim.rotation,
    scale: actor.view.scale.x,
  };
}

for (const side of [-1, 1] as const) {
  void test(`the turkey on side ${side} pulls the chock and the tread stays planted at the moving heel`, (t) => {
    const scene = cheese(t, side);
    const { s, host, stage, chock, until } = scene;
    const parked = sampled(scene);
    until(() => host.d < 165);
    const rolling = sampled(scene);
    assert.equal(chock.visible, false);
    const run = (parked.x - rolling.x) * side;
    assert.ok(run > 25);
    assert.ok(
      Math.abs((rolling.spin - parked.spin) * 68 * rolling.scale - run) < 0.01,
    );
    until(() => kickable(s, host, host.side));
    const pose = sampled(scene);
    for (const [w, h] of [
      [568, 320],
      [854, 248],
      [1366, 768],
    ] as const)
      sampled(scene, w, h);
    assert.deepEqual(sampled(scene), pose);
    const porters = stage.getChildrenByLabel('cheese porter');
    assert.equal(porters.length, 2);
    for (const porter of porters) {
      const axle = scene.hub.position;
      assert.ok(
        Math.abs(Math.hypot(porter.x - axle.x, porter.y - axle.y) - 68) < 0.001,
      );
    }
  });
}

void test('the Swiss cut and three removable bites leave solid cheese at the heel and floor through the entire roll', (t) => {
  const p = new CheeseProps('turkey');
  t.after(() => p.stage.destroy({ children: true, context: true }));
  const inside = (x: number, y: number) => p.rim.containsPoint({ x, y });
  assert.equal(inside(-56, 7), false);
  for (const bite of p.bites) {
    const point = bite.toGlobal({ x: 55, y: 0 });
    assert.equal(inside(point.x, point.y), false);
    assert.equal(bite.containsPoint({ x: 55, y: 0 }), true);
  }
  for (let roll = 44; roll <= 182; roll++) {
    const angle = roll / 68;
    const x = 67 * Math.cos(angle);
    const y = 67 * Math.sin(angle);
    assert.equal(inside(x, -y), true);
    assert.equal(inside(y, x), true);
  }
});

for (const side of [-1, 1] as const) {
  void test(`the wheel clears the cook on side ${side} and loses one real bite per kick until the next chock`, (t) => {
    const { s, host, actor, hub, rim, kick, draw, until } = cheese(t, side);
    const chef = findPerformer(actor.view, 'last-turkey');
    const portions = rim.getChildrenByLabel('cheese bite');
    const remaining = () => portions.filter((piece) => piece.visible).length;
    const pass = host.count;
    until(() => host.d < 100);
    draw();
    assert.ok(hub.x + side * chef.x >= 136);
    assert.equal(remaining(), 3);
    for (const left of [2, 1, 0]) {
      kick();
      for (let j = 0; j < 8; j++) stepOnce(s);
      draw();
      assert.equal(remaining(), left);
    }
    until(() => host.count > pass);
    draw();
    assert.equal(remaining(), 3);
    assert.equal(chef.scale.x, 1);
    assert.equal(Math.abs(chef.x), 0);
  });
}

void test('three real kicks slow the mouse, stop its pedals and send the cheese through its owner', (t) => {
  const scene = cheese(t, 1);
  const { s, host, actor, bout, lid, kick, until, draw, rim, stage } = scene;
  const chef = findPerformer(actor.view, 'last-turkey');
  const crank = findPerformer(actor.view, 'pedals');
  kick();
  assert.equal(bout.move, 'slow');
  assert.equal(lid.visible, false);
  kick();
  assert.equal(bout.move, 'stall');
  until(() => !host.shove);
  const held = sampled(scene);
  const feet = crank.rotation;
  for (let i = 0; i < 10; i++) stepOnce(s);
  assert.deepEqual(sampled(scene), held);
  assert.equal(crank.rotation, feet);
  assert.equal(lid.visible, false);
  kick();
  assert.equal(bout.move, 'reverse');
  for (let i = 0; i < 5; i++) {
    for (let j = 0; j < 10; j++) stepOnce(s);
    draw();
  }
  assert.ok(rim.rotation < held.spin);
  assert.equal(lid.visible, true);
  assert.ok(chef.scale.y < 0.25);
  assert.equal(stage.getChildrenByLabel('rolling rind', true).length, 1);
  actor.finish(s.time, 0);
  actor.finish(s.time + 0.4, 0.4);
  assert.equal(stage.visible, false);
  assert.equal(chef.scale.y, 1);
  assert.equal(lid.visible, false);
});

void test('a failed shove lets the wheel reset after one hurt without making the turkey a sandwich', (t) => {
  const scene = cheese(t, -1);
  const { s, host, bout, actor, lid, stage, draw, until, kick } = scene;
  const before = s.tally.hurts;
  const pass = host.count;
  kick();
  until(() => bout.move === 'reset');
  draw();
  assert.equal(s.tally.hurts, before + 1);
  assert.equal(lid.visible, false);
  assert.equal(findPerformer(actor.view, 'last-turkey').scale.y, 1);
  until(() => host.count > pass);
  draw();
  assert.equal(s.tally.hurts, before + 1);
  assert.equal(bout.taps, 0);
  assert.equal(lid.visible, false);
  assert.equal(stage.getChildrenByLabel('cheese axle').length, 1);
});

void test('a knockout interrupts the moving wheel before any return can flatten the surviving pose', (t) => {
  const { s, host, actor, stage, lid, draw, until } = cheese(t, 1);
  until(() => host.d < 180);
  draw();
  assert.equal(stage.visible, true);
  host.hp = 1;
  s.meter.armed = true;
  s.meter.meter = 1;
  s.meter.weapon = 'nuke';
  tapFury(s, host.side);
  const events = stepOnce(s);
  assert.ok(
    events.some(
      (ev) => ev.type === 'kill' && ev.uid === host.uid && ev.cause === 'super',
    ),
  );
  actor.finish(s.time, 0);
  assert.equal(stage.visible, false);
  actor.finish(s.time + 0.25, 0.25);
  assert.equal(lid.visible, false);
  assert.equal(findPerformer(actor.view, 'last-turkey').scale.y, 1);
});

void test('a paid POWER move catches Ray’s wheel during its approach without awarding a reverse', (t) => {
  const scene = cheese(t, 1, 52);
  const { s, host, bout, lid, draw } = scene;
  assert.equal(host.actor, 'ray');
  s.tally.hits = specialCost(s.stop);
  const keys = ['L', 'R', 'R', 'L', 'P', 'R', 'S'] as const;
  for (const key of keys) {
    playButtons(s, key);
    for (let i = 1; i < 10; i++) stepOnce(s);
    draw();
  }
  assert.equal(s.meter.special?.footwork?.code, 'LRRL.RR');
  const before = host.hp;
  scene.until(() => host.hp < before);
  sampled(scene);
  assert.equal(bout.move, 'slow');
  assert.equal(bout.taps, 1);
  assert.equal(lid.visible, false);
  for (let j = 0; j < 6; j++) {
    for (let i = 0; i < 10; i++) stepOnce(s);
    draw();
    assert.equal(lid.visible, false);
  }
});

function hitch(t: TestContext, stop: number, seed: number) {
  const { s, actors, draw, advance, pony, cast } = contactStage(t);
  const { s: start, host } = bossBout(stop, seed);
  Object.assign(s, start);
  const layout = fitLayout(knockoutScreen(568, 320), 'mobile');
  const frame = (ticks = 0) => {
    for (let i = 0; i < ticks; i++) advance();
    draw(layout.span);
  };
  frame();
  for (let i = 0; i < 700 && !kickable(s, host, host.side); i++) {
    advance();
    if (i % 10 === 0) frame();
  }
  frame();
  const body = cast.headliner(host.uid);
  if (!body) assert.fail('Missing headliner');
  const tall = body.scale.y;
  const side = host.side;
  const strike = () => {
    const events = advance(side === 1 ? 'R' : 'L');
    frame(9);
    return events;
  };
  const release = () => {
    frame(10);
    assert.equal(body.scale.y, tall);
    assert.equal(cast.blows.held(host.uid), false);
  };
  return { actors, host, body, tall, layout, pony, cast, strike, release };
}

for (const side of [-1, 1] as const) {
  void test(`three kicks on side ${side} at 12 Hz press one wheel onto the turf and keep the shoe on its edge`, (t) => {
    const { actors, host, body, tall, layout, pony, strike, release } = hitch(
      t,
      7,
      side === 1 ? 11 : 15,
    );
    const hub = findPerformer(actors, 'cheese axle');
    for (const move of ['slow', 'stall', 'reverse']) {
      strike();
      assert.equal(host.bout?.move, move);
      const tip = hub.toGlobal({ x: 68, y: 0 });
      const foot = shoeTip(pony, side);
      assert.ok(Math.hypot(tip.x - foot.x, tip.y - foot.y) < 0.01);
      const base = hub.toGlobal({ x: 0, y: 68 });
      assert.ok(layout.ground + base.y * layout.zoom < layout.pads.L.y);
      assert.ok(body.scale.y > tall && body.scale.y < 1.19 * tall);
    }
    release();
  });
}

for (const stop of [0, 2]) {
  void test(`the pitcher on level ${stop + 1} takes a returned shot while the hoof stays on its actual target`, (t) => {
    const { host, body, tall, pony, cast, strike, release } = hitch(
      t,
      stop,
      11,
    );
    const side = host.side;
    const events = strike();
    const reply = events.find((ev) => ev.type === 'hit' && ev.uid === host.uid);
    if (reply?.type !== 'hit' || reply.returned === undefined)
      assert.fail('Expected a return');
    const impact = cast.blows.point(reply.returned);
    if (!impact) assert.fail('Missing impact on the shot');
    const foot = shoeTip(pony, side);
    assert.ok(Math.hypot(impact.x - foot.x, impact.y - foot.y) < 0.01);
    assert.equal(body.scale.y, tall);
    assert.equal(cast.blows.held(host.uid, 'shoe'), false);
    assert.equal(cast.blows.held(reply.returned, 'shoe'), true);
    release();
  });
}
