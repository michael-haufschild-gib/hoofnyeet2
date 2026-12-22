import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { hasAct } from '../../src/sim/content/bosses';
import { kickable } from '../../src/sim/combat/kick';
import { tapFury } from '../../src/sim/sim';
import { STEP } from '../../src/sim/tuning';
import type { Enemy, Side } from '../../src/sim/types/types';
import { headlinerRoom } from '../../src/view/headliners/dais';
import { Headliner } from '../../src/view/headliners/headliner';
import { CastingOffice } from '../../src/view/openers/bout/company';
import { costumePath, headlinerPath } from '../../src/view/players/program';
import { playButtons } from '../combat/entrants';
import { bossBout } from '../combat/late-cast';
import { standsLayout } from '../controls/stand-fixture';
import { findPerformer } from '../headliners/rehearsal';
import { stepOnce } from '../support/fury-bot';
import { theatre } from '../support/theatre';

async function hearing(t: TestContext, seed: number, stop = 3) {
  const { s, host } = bossBout(stop, seed);
  const b = host.bout;
  if (b?.kind !== 'tower')
    assert.fail('Boss is missing the management pyramid');
  const art = theatre(t);
  if (!hasAct(host.actor)) assert.fail('Missing tower costume');
  await art.load(headlinerPath(host.actor));
  await art.load(costumePath('tribunal'));
  await art.load(costumePath('objection'));
  const cast = new CastingOffice();
  const ticket = cast.cast(art, s, host);
  const player = ticket.player;
  if (!(player instanceof Headliner)) assert.fail('Missing office goose');
  t.after(() => {
    player.dispose();
    ticket.shadow.destroy();
    cast.shade.destroy();
  });
  const find = (label: string) => findPerformer(player.view, label);
  function pose(width = 320, height = 568) {
    const layout = standsLayout(width, height);
    ticket.place(s, host, s.time, layout.span, false, headlinerRoom(layout));
    return layout;
  }
  function advance(done: () => boolean, defend = false) {
    const end = s.step + 900;
    while (!done() && s.step < end) {
      if (defend)
        for (const e of s.enemies)
          if (kickable(s, e, e.side)) tapFury(s, e.side);
      stepOnce(s);
      if (s.step % 10 === 0) pose();
    }
    assert.ok(done(), 'missed the tier at ' + s.step);
    pose();
  }
  function kick(e: Enemy) {
    advance(() => kickable(s, e, e.side));
    tapFury(s, e.side);
    const events = stepOnce(s);
    assert.ok(events.some((ev) => ev.type === 'hit' && ev.uid === e.uid));
    pose();
  }
  return { s, b, host, player, find, pose, advance, kick };
}

type Hearing = Awaited<ReturnType<typeof hearing>>;

function pointed(ring: Hearing, side: Side) {
  const { player, host, find, pose } = ring;
  assert.equal(host.side, side);
  for (const [width, height] of [
    [320, 568],
    [568, 320],
    [854, 248],
    [1280, 800],
  ] as const) {
    const layout = pose(width, height);
    const tip = find('bracing fist');
    const finger = player.view.toLocal({ x: 0, y: 0 }, tip);
    assert.ok(Math.abs(finger.x - side * (host.d - 250)) < 0.01);
    assert.ok(Math.abs(finger.y + 50) < 0.01);
    assert.ok(
      Math.hypot(player.contact.x - finger.x, player.contact.y - finger.y) <
        0.01,
    );
    const world = tip.toGlobal({ x: 0, y: 0 });
    assert.ok(world.x * side > 65 && Math.abs(world.x) < layout.span - 15);
    assert.ok(layout.ground + layout.zoom * world.y < layout.pads.L.y);
    assert.ok(tip.getBounds().width * layout.zoom > 14);
  }
}

void test('two paid porters buckle their own columns, flatten the first tier and expose a real hand for the next kick', async (t) => {
  const ring = await hearing(t, 11);
  const { s, b, host, find, pose, advance, kick } = ring;
  pose();
  assert.equal(find('corporate ladder').visible, false);
  advance(() => host.count === 1);
  const shoulder = s.enemies.filter(
    (e) => e.job === 'support' && e.owner === host.uid,
  );
  assert.equal(shoulder.length, 2);
  const [front, rear] = shoulder;
  if (!front || !rear) assert.fail('Missing live porters');
  assert.equal(front.side, host.side);
  assert.equal(front.x, host.side * 196);
  assert.equal(rear.x, host.side * 304);
  const strip = pose(854, 248);
  const wig = find('wig').getBounds();
  assert.ok(strip.ground + strip.zoom * wig.y > 4);
  const seat = find('leather seat');
  const high = seat.y;
  assert.ok(high < -90);
  kick(front);
  assert.equal(b.lean, front.side);
  advance(() => s.time >= b.hit + 0.17);
  assert.ok(seat.rotation * -host.side * front.side > 0.12);
  const brace = find('bracing fist');
  assert.ok(brace.x < -38 && brace.y > -31);
  const feet = find('interns').children;
  assert.ok((feet[1]?.scale.y ?? 1) < (feet[0]?.scale.y ?? 0) - 0.2);
  assert.equal(rear.side, -host.side);
  kick(rear);
  assert.equal(b.tier, 1);
  assert.equal(b.move, 'drop');
  advance(() => s.time >= b.hit + 0.22);
  assert.ok(seat.y - high > 40);
  assert.ok((feet[0]?.scale.y ?? 1) < 0.3);
  const face = findPerformer(find('interns'), 'bald spot');
  assert.ok(face.rotation < -1.3);
  advance(() => kickable(s, host, host.side));
  assert.ok(b.free && b.free > s.time);
  pointed(ring, 1);
  const hp = host.hp;
  kick(host);
  assert.equal(host.hp, hp - 1);
  assert.equal(b.free, undefined);
});

void test('the last settlement turns the bottom manager into a planted caster and an interrupted knockout clears the step', async (t) => {
  const ring = await hearing(t, 1);
  const { s, b, host, find, player, advance } = ring;
  advance(() => b.move === 'chair' && kickable(s, host, host.side), true);
  assert.equal(b.tier, 0);
  assert.equal(find('bracing fist').visible, false);
  const tyre = find('emergency caster');
  const centre = player.view.toLocal({ x: 0, y: 0 }, tyre);
  assert.ok(Math.abs(centre.y + 32) < 0.01);
  const { x, y } = player.contact;
  const distance = Math.hypot(centre.x - x, centre.y - y);
  assert.ok(distance > 29 && distance < 33);
  const angle = tyre.rotation;
  advance(() => host.d < 100);
  assert.ok(tyre.rotation - angle > 0.95);
  const platform = find('corporate ladder');
  player.finish(s.time, 0.07);
  assert.ok(platform.scale.y > 0.5 && platform.scale.y < 0.9);
  player.finish(s.time, 0.21);
  assert.equal(platform.visible, false);
});

void test('a left lane collapse still puts the offered glove on the toe after turning the phone', async (t) => {
  const ring = await hearing(t, 1);
  const { s, host, b, advance, kick, find } = ring;
  advance(() => host.count === 1);
  const front = s.enemies.find(
    (e) => e.job === 'support' && e.owner === host.uid,
  );
  if (!front) assert.fail('Missing front bearer');
  kick(front);
  advance(() => s.time >= b.hit + 0.17);
  const glove = find('bracing fist');
  assert.ok(
    glove.toGlobal({ x: 0, y: 0 }).x <
      find('leather seat').toGlobal({ x: 0, y: 0 }).x,
  );
  advance(() => kickable(s, host, host.side));
  pointed(ring, -1);
  kick(host);
  assert.equal(b.move, 'drop');
  assert.equal(b.tier, 1);
});

void test('a live opening kick followed by POWER flattens one tier before the fatal pose cuts off its fall', async (t) => {
  const { s, host, b, advance, find, player } = await hearing(t, 17, 21);
  advance(() => host.count === 1);
  const strike = Math.round(host.at / STEP) - 4;
  const start = strike - 46 - 45;
  advance(() => s.step === start - 1);
  for (const key of ['L', 'L', 'P', 'S'] as const) {
    playButtons(s, key);
    if (key !== 'S') {
      const next = s.step + 14;
      advance(() => s.step === next);
    }
  }
  assert.equal(b.move, 'brace');
  const seat = find('leather seat');
  const before = seat.y;
  advance(() => s.step === strike - 1);
  const blows = playButtons(s);
  assert.ok(
    blows.some(
      (ev) =>
        ev.type === 'hit' &&
        ev.uid === host.uid &&
        ev.footwork?.code === 'LLRR.LL',
    ),
  );
  assert.equal(b.tier, 1);
  advance(() => s.step === strike + 12);
  assert.ok(seat.y > before && seat.y < -57);
  player.finish(s.time, 0.2);
  assert.equal(find('corporate ladder').visible, false);
});

void test('both lanes lose a full storey and eject the same flattened manager above the glove on a phone', async (t) => {
  for (const seed of [1, 11]) {
    const { s, host, find, advance, kick, pose } = await hearing(t, seed);
    advance(() => host.count === 1);
    const porters = s.enemies.filter(
      (e) => e.job === 'support' && e.owner === host.uid,
    );
    const [front, rear] = porters;
    assert.ok(front?.side === host.side);
    assert.ok(rear?.owner === host.uid);
    const staff = find('interns');
    const face = findPerformer(staff, 'bald spot');
    const seat = find('leather seat');
    const point = { x: 0, y: 0 };
    const start = seat.toGlobal(point);
    const zoom = pose().zoom;
    assert.ok(face.getBounds().height * zoom > 24);
    kick(front);
    const lean = s.step + 24;
    advance(() => s.step === lean);
    const edge = seat.toGlobal({ x: 70, y: 0 });
    const back = seat.toGlobal({ x: -70, y: 0 });
    assert.ok(Math.abs(edge.y - back.y) * zoom > 12);
    const short = pose(854, 248);
    assert.ok(short.ground + short.zoom * find('wig').getBounds().y > 4);
    assert.equal(rear.side, -host.side);
    kick(rear);
    const hit = s.step;
    advance(() => s.step === hit + 24);
    assert.ok((seat.toGlobal(point).y - start.y) * zoom > 25);
    const flat = face.toGlobal(point);
    for (const gap of [24, 8, 8]) {
      for (let tick = 0; tick < gap; tick++) stepOnce(s);
      pose();
      const thrown = face.toGlobal(point);
      assert.ok(staff.visible && staff.alpha > 0.9);
      assert.ok((flat.y - thrown.y) * zoom > 42);
      assert.ok(
        (thrown.y - find('bracing fist').toGlobal(point).y) * zoom < -24,
      );
      assert.ok(host.side * thrown.x * zoom > 50);
    }
    advance(() => s.step === hit + 100);
    assert.equal(staff.visible, false);
    assert.equal(find('directors').visible, true);
  }
});
