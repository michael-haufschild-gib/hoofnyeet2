import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { kickable } from '../../src/sim/combat/kick';
import { tapFury } from '../../src/sim/sim';
import type { Enemy, FuryState } from '../../src/sim/types/types';
import { fitLayout } from '../../src/view/stage';
import { CastingOffice } from '../../src/view/openers/bout/company';
import { Headliner } from '../../src/view/headliners/headliner';
import type { FuryArt } from '../../src/view/art';
import { bossBout } from '../combat/late-cast';
import { findPerformer } from '../headliners/rehearsal';
import { knockoutScreen } from '../interval/knockout';
import { stepOnce } from '../support/fury-bot';
import { shaderCanvas } from '../support/shader-canvas';
import { isPaintedSprite, theatre } from '../support/theatre';

function reach(s: FuryState, found: () => boolean) {
  for (let i = 0; i < 540 && !found(); i++) stepOnce(s);
  assert.ok(found(), 'missed the hatch at step ' + s.step);
}

function tick(s: FuryState, count: number) {
  const until = s.step + count;
  reach(s, () => s.step === until);
}

function hire(t: TestContext, bill: ReturnType<typeof bossBout>, art: FuryArt) {
  const office = new CastingOffice();
  const { s, host } = bill;
  const { bout } = host;
  if (bout?.kind !== 'hatch') assert.fail('Wrong opening on ' + host.actor);
  const member = office.cast(art, s, host);
  const { player, sprite } = member;
  if (!(player instanceof Headliner)) assert.fail('Missing boss');
  t.after(() => {
    player.dispose();
    member.shadow.destroy();
    office.clear();
    office.shade.destroy();
  });
  function worker(e: Enemy) {
    const extra = office.cast(art, s, e);
    t.after(() => {
      extra.sprite.destroy({ children: true });
      extra.shadow.destroy();
    });
    return extra;
  }
  const pose = (span = 290) => member.place(s, host, s.time, span);
  const part = (label: string) => findPerformer(sprite, label);
  const hall = part('union hatch');
  const door = part('gangplank');
  const tie = part('manager tie');
  const cap = part('strike cap');
  const face = part('shop steward');
  const glove = part('lid grip');
  return {
    s,
    host,
    bout,
    pose,
    player,
    hall,
    door,
    tie,
    cap,
    face,
    glove,
    worker,
  };
}

type Shift = ReturnType<typeof hire>;

function atPin({ host, player, cap, pose }: Shift, span = 290) {
  pose(span);
  const { x, y } = player.view.toLocal({ x: 0, y: 0 }, cap);
  assert.ok(Math.abs(x - host.side * (host.d - 250)) < 0.001);
  assert.ok(Math.abs(y + 51) < 0.001);
  assert.ok(Math.abs(x - player.contact.x) < 0.001);
  assert.ok(Math.abs(y - player.contact.y) < 0.001);
}

function crossSill(shift: Shift, employee: Enemy) {
  const { s, door, pose, worker } = shift;
  const extra = worker(employee);
  for (const [width, height] of [
    [320, 568],
    [568, 320],
    [854, 248],
    [1280, 720],
  ] as const) {
    const { span, zoom } = fitLayout(knockoutScreen(width, height));
    pose(span);
    extra.place(s, employee, s.time, span);
    const launch = door.getGlobalPosition();
    const dx = launch.x - extra.x;
    const dy = launch.y - (extra.y + extra.h * 0.47);
    assert.ok(Math.hypot(dx, dy) * zoom < 4, width + 'px crew missed sill');
  }
}

void test('the shop steward stamps the jammed hatch open and yields to the real first shift from that exact sill', async (t) => {
  shaderCanvas(t);
  const art = theatre(t);
  const bill = bossBout(4, 11);
  await art.prepareStop(bill.s.route, 4);
  const shift = hire(t, bill, art);
  const { s, host, bout, pose, player, hall, door, cap, face, glove } = shift;
  pose();
  assert.equal(hall.visible, false);
  reach(s, () => host.path.type === 'hold');
  pose();
  assert.equal(hall.visible, true);
  assert.equal(door.rotation, -Math.PI / 2);
  const boot = cap.parent;
  if (!boot) assert.fail('Boot outside the mechanism');
  const steel = boot.y;
  tick(s, 10);
  pose();
  assert.ok(boot.y < steel - 20);
  assert.ok(door.rotation > -0.9);
  for (let i = 0; i < 16 && host.count === 0; i++) {
    stepOnce(s);
    pose(417);
    const palm = door.toLocal({ x: 0, y: 0 }, glove);
    assert.ok(Math.abs(palm.y + 25) < 0.01, 'glove left the rail at ' + s.step);
    assert.ok(palm.x >= 8 && palm.x <= 48);
  }
  assert.equal(host.count, 1);
  assert.equal(bout.move, 'door');
  const hands = s.enemies.filter(
    (e) => e.owner === host.uid && e.job === 'union',
  );
  assert.equal(hands.length, 2);
  assert.equal(bout.sent, hands.length);
  const launch = door.getGlobalPosition();
  for (const worker of hands) {
    assert.equal(worker.path.type, 'arc');
    assert.ok(Math.abs(launch.x - worker.x) < 0.01);
    assert.ok(Math.abs(launch.y + worker.y) < 0.01);
    crossSill(shift, worker);
  }
  const count = hall.children.length;
  const from = face.y;
  const grip = glove.x;
  tick(s, 20);
  pose(417);
  assert.ok(face.y < from - 4);
  assert.ok(glove.x > grip + 16);
  const parked = glove.getGlobalPosition();
  pose(417);
  assert.deepEqual(glove.getGlobalPosition(), parked);
  tick(s, 12);
  pose(417);
  assert.ok(glove.x < grip + 12, 'foreman did not reach back between hires');
  tick(s, 12);
  pose(417);
  assert.ok(glove.x > grip + 16, 'second worker did not dislodge the hand');
  tick(s, 24);
  pose(417);
  assert.ok(Math.abs(glove.x - grip) < 0.1);
  player.finish(s.time);
  player.finish(s.time + 0.25, 0.25);
  assert.equal(hall.visible, false);
  assert.equal(hall.children.length, count);
});

function prepareDuel(t: TestContext) {
  shaderCanvas(t);
  const shift = hire(t, bossBout(4), theatre(t));
  const { s, host } = shift;
  const employee = () =>
    s.enemies.find(
      (e) =>
        e.job === 'union' && e.owner === host.uid && kickable(s, e, host.side),
    );
  for (let i = 0; i < 2; i++) {
    reach(s, () => !!employee());
    const target = employee();
    if (!target) assert.fail('Missing employee');
    tapFury(s, host.side);
    assert.ok(
      stepOnce(s).some((ev) => ev.type === 'kill' && ev.uid === target.uid),
    );
    assert.equal(shift.bout.move, 'door');
  }
  reach(s, () => kickable(s, host, host.side));
  atPin(shift);
  assert.equal(shift.bout.move, 'door');
  return shift;
}

void test('a hoof drives the same brass toe home and catches the foreman by his tie across skipped frames', (t) => {
  const shift = prepareDuel(t);
  const { s, host, bout, face, tie, pose, door } = shift;
  const paid = bout.sent;
  const original = face.y;
  tapFury(s, host.side);
  const events = stepOnce(s);
  assert.ok(events.some((ev) => ev.type === 'hit' && ev.uid === host.uid));
  assert.equal(bout.move, 'jammed');
  atPin(shift);
  const start = host.d;
  tick(s, 10);
  atPin(shift, 417);
  assert.ok(host.d > start + 55);
  assert.ok(face.y < original - 20);
  tick(s, 20);
  pose();
  const snag = shift.hall.toLocal({ x: 0, y: 40 }, tie);
  assert.ok(Math.abs(snag.x - 10) < 0.01);
  assert.ok(Math.abs(snag.y + 94) < 0.01);
  assert.equal(door.rotation, -Math.PI / 2);
  for (let i = 0; i < 50 && host.count === 1; i++) {
    const y = face.y;
    stepOnce(s);
    pose();
    assert.ok(Math.abs(face.y - y) < 5, 'foreman snapped loose at ' + s.step);
  }
  assert.equal(host.count, 2);
  assert.equal(bout.sent, paid);
});

void test('a missed strike closes the hatch without pinching the tie or replaying the shove', (t) => {
  const shift = prepareDuel(t);
  const { s, host, pose, tie, door, bout } = shift;
  reach(s, () => bout.move === 'closed');
  assert.equal(bout.hit, -1);
  assert.ok(host.shove && host.shove.from <= 68.01);
  atPin(shift);
  tick(s, 10);
  atPin(shift);
  tick(s, 10);
  pose();
  assert.equal(door.rotation, -Math.PI / 2);
  assert.equal(tie.scale.y, 1);
  assert.ok(Math.abs(tie.rotation) < 0.56);
  tick(s, 3);
  assert.equal(host.shove, null);
});

function inFrame(shift: Shift, width: number, height: number) {
  const { span, zoom, ground } = fitLayout(knockoutScreen(width, height));
  atPin(shift, span);
  for (const part of [shift.face, shift.door, shift.cap]) {
    const b = part.getBounds();
    assert.ok(b.minX > -span && b.maxX < span, part.label);
    assert.ok(ground + b.minY * zoom > 0, part.label);
    assert.ok(ground + b.maxY * zoom < height, part.label);
  }
  assert.ok(shift.face.getBounds().width * zoom > 20);
  assert.ok(shift.cap.getBounds().width * zoom > 14);
}

void test('all four employers bring their own working costume and keep the striking edge in frame on either perch', async (t) => {
  shaderCanvas(t);
  const art = theatre(t);
  const sides = new Set<number>();
  const actors: string[] = [];
  for (const stop of [4, 10, 14, 18]) {
    const bill = bossBout(stop);
    const { host, s } = bill;
    await art.prepareStop(s.route, stop);
    const shift = hire(t, bill, art);
    for (const part of [
      shift.face,
      shift.glove,
      findPerformer(shift.hall, 'work shoe'),
    ]) {
      assert.ok(isPaintedSprite(part));
      assert.equal(part.texture.width, 144);
    }
    actors.push(host.actor);
    sides.add(host.side);
    reach(s, () => kickable(s, host, host.side));
    inFrame(shift, 320, 568);
    inFrame(shift, 568, 320);
    inFrame(shift, 854, 248);
    inFrame(shift, 1280, 720);
    inFrame(shift, 320, 568);
  }
  assert.deepEqual(actors, ['mothership', 'appendix', 'popcorn', 'shitbeard']);
  assert.deepEqual(sides, new Set([-1, 1]));
});
