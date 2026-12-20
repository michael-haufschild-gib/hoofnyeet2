import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { Litter } from '../../src/view/arena/litter';
import { STEP } from '../../src/sim/tuning';
import { FuryArt } from '../../src/view/art';
import { CastView } from '../../src/view/cast';
import { Headliner } from '../../src/view/headliners/headliner';
import { PonyView } from '../../src/view/pony-view';
import { CastMember } from '../../src/view/players/member';
import { bossBout } from '../combat/late-cast';
import { playButtons } from '../combat/entrants';
import { findPerformer } from '../headliners/rehearsal';
import { perfectBot } from '../support/fury-bot';
import { shaderCanvas } from '../support/shader-canvas';

function machine(t: TestContext, seed = 11, span = 290) {
  shaderCanvas(t);
  const { s, host } = bossBout(0, seed);
  const art = new FuryArt();
  const scene = new Litter().view;
  const floor = scene.addChild(new Litter().view);
  const markers = floor.addChild(new Litter().view);
  const actors = scene.addChild(new Litter().view);
  const cast = new CastView(actors, floor, art);
  const pony = new PonyView(art);
  actors.addChild(pony.view);
  cast.update(s, s.time, 0, span);
  const advance = (
    steps: number,
    press?: Parameters<typeof playButtons>[1],
    stride = 1,
  ) => {
    for (let i = 0; i < steps; i++) {
      const events = press
        ? playButtons(s, press)
        : playButtons(s, ...ordinary(s));
      for (const ev of events) {
        if (ev.type === 'kick') {
          pony.kick(s, ev);
          cast.blows.expect(ev);
        }
        if (ev.type === 'shot') {
          cast.fire(s, ev.owner, ev.uid);
          cast.enter(s, ev.uid, span);
        }
        if (ev.type === 'hit') cast.contact(pony, s, ev);
        if (ev.type === 'kill' && ev.kind === 'boss')
          cast.blows.after(ev.uid, () => cast.depart(ev.uid)?.dispose());
      }
      if ((i + 1) % stride && i + 1 < steps) continue;
      const dt = STEP * ((i % stride) + 1);
      cast.update(s, s.time, dt, span);
      pony.update(s, s.time, dt, 1);
    }
  };
  t.after(() => {
    cast.clear();
    scene.destroy({ children: true });
    pony.shadow.destroy({ context: true });
    art.dispose();
  });
  return { scene, cast, floor, markers, host, s, art, advance };
}

function ordinary(s: ReturnType<typeof bossBout>['s']) {
  const keys: Parameters<typeof playButtons>[1][] = [];
  perfectBot(s, (key) => keys.push(key));
  return keys;
}

for (const seed of [11, 3]) {
  void test(`the starring Combine rolls to the opposite phone edge behind both markers and keeps the feed pin on its moving teeth for seed ${seed}`, (t) => {
    const { floor, cast, host, markers, advance } = machine(t, seed);
    const bed = findPerformer(floor, 'Combine apron');
    assert.equal(bed.visible, false);
    advance(125);
    assert.equal(bed.visible, true);
    assert.ok(floor.getChildIndex(bed) < floor.getChildIndex(markers));
    const hub = findPerformer(bed, 'tail pulley');
    const upper = findPerformer(bed, 'feed pin');
    const body = cast.headliner(host.uid);
    if (!body) throw new Error('Unseated Combine');
    const mill = findPerformer(body, 'mill');
    for (let i = 0; i < 185; i++) {
      advance(1);
      const at = floor.toLocal({ x: 0, y: 0 }, hub);
      assert.ok(Math.abs(at.x * host.side + 270) < 0.01);
      assert.equal(at.y, -17);
      assert.ok(hub.getBounds().bottom < 6);
      const nip = floor.toLocal({ x: -72, y: 5 }, mill);
      const pin = floor.toLocal({ x: 0, y: 0 }, upper);
      assert.ok(Math.hypot(pin.x - nip.x, pin.y - nip.y) < 0.01);
    }
    cast.clear();
    assert.equal(bed.destroyed, true);
    assert.equal(floor.children.includes(bed), false);
  });
}

void test('a real miss hauls the apron in faster while a returned egg reverses the cleats before the delayed bite', (t) => {
  const { floor, cast, s, host, advance } = machine(t);
  advance(184);
  const bed = findPerformer(floor, 'Combine apron');
  const wheel = findPerformer(bed, 'tail pulley');
  const sign = findPerformer(bed, 'haul arrow');
  const start = wheel.rotation;
  advance(6);
  const steady = wheel.rotation - start;
  const before = wheel.rotation;
  advance(1, host.side === 1 ? 'L' : 'R');
  assert.equal(s.pony.lastKick.grade, 'whiff');
  advance(5);
  assert.ok(wheel.rotation - before > steady * 1.8);
  assert.ok(wheel.x > -230);
  assert.ok(sign.scale.x > 0);
  const hits = s.tally.hits;
  for (let i = 0; i < 110 && s.tally.hits === hits; i++) advance(1);
  assert.equal(s.tally.hits, hits + 1);
  const contact = wheel.rotation;
  advance(9);
  assert.ok(wheel.rotation < contact - 0.6);
  assert.ok(sign.scale.x < 0);
  const held = wheel.rotation;
  cast.update(s, s.time, 0, 290);
  assert.equal(wheel.rotation, held);
  advance(20);
  const lunch = findPerformer(cast.headliner(host.uid) ?? floor, 'lunch');
  assert.equal(lunch.visible, true);
  advance(95);
  assert.equal(lunch.visible, false);
  assert.ok(sign.scale.x > 0);
});

void test('the apron folds against its own hub during the crossing and unfurls from the other bank', (t) => {
  const { floor, host, advance } = machine(t, 11, 580);
  const bed = findPerformer(floor, 'Combine apron');
  const first = host.side;
  advance(512);
  assert.equal(bed.scale.x, first);
  advance(67);
  assert.equal(host.path.type, 'arc');
  assert.equal(bed.visible, false);
  advance(86);
  assert.equal(bed.visible, true);
  assert.equal(bed.scale.x, -first);
  const hub = findPerformer(bed, 'tail pulley');
  assert.ok(Math.abs(hub.x + 560) < 0.01);
});

void test('a visiting Combine keeps the sheep, rollers and egg but leaves the floor to its host', (t) => {
  shaderCanvas(t);
  const { s, host } = bossBout(0);
  const art = new FuryArt();
  const member = new CastMember(art, s, host, true);
  const root = new Litter().view;
  root.addChild(member.sprite, member.shadow);
  member.place(s, host, s.time + 0.47, 290);
  if (!(member.player instanceof Headliner)) throw new Error('No guest');
  assert.equal(member.player.grinder?.belt, undefined);
  const mill = findPerformer(root, 'mill');
  assert.equal(mill.getChildrenByLabel('grinder', true).length, 4);
  assert.equal(root.getChildrenByLabel('Combine apron', true).length, 0);
  root.destroy({ children: true });
  art.dispose();
});

void test('the final recoil folds the apron into the moving mill before the flywheel gets bitten', (t) => {
  const { floor, cast, s, host, advance } = machine(t, 3);
  advance(170);
  const body = cast.depart(host.uid);
  if (!body) throw new Error('Combine missing at its exit');
  const track = findPerformer(floor, 'Combine apron');
  const pin = findPerformer(track, 'feed pin');
  const tail = findPerformer(track, 'tail pulley');
  const mill = findPerformer(body.view, 'mill');
  const original = tail.x;
  body.hit(s.time, 'hoof');
  for (let frame = 1; frame <= 12; frame++) {
    const age = frame / 60;
    body.view.x -= 1.5;
    body.view.y -= 3;
    body.finish(s.time + age, age);
    const at = floor.toLocal({ x: -72, y: 5 }, mill);
    const end = floor.toLocal({ x: 0, y: 0 }, pin);
    assert.ok(Math.hypot(at.x - end.x, at.y - end.y) < 0.01);
  }
  assert.ok(tail.x > original + 220);
  body.finish(s.time + 0.32, 0.32);
  assert.equal(track.visible, false);
  body.dispose();
  assert.equal(track.destroyed, true);
});

void test('a display drawing every eighth tick lands the same drive, counterweight and second lunch after a returned egg', (t) => {
  const fast = machine(t);
  const sparse = machine(t);
  fast.advance(328);
  sparse.advance(328, undefined, 8);
  for (const label of ['tail pulley', 'haul arrow', 'drive wheel', 'seconds']) {
    const a = findPerformer(fast.scene, label);
    const b = findPerformer(sparse.scene, label);
    assert.equal(a.visible, true);
    assert.equal(b.visible, true);
    assert.equal(a.x, b.x);
    assert.equal(a.y, b.y);
    assert.equal(a.rotation, b.rotation);
    assert.equal(a.scale.x, b.scale.x);
  }
});

void test('a Combine exhibition at level 43 with the learned right command ends 204 ticks sooner and keeps the feed pin attached through the last held hoof', (t) => {
  const { floor, cast, s, host, advance } = machine(t);
  const ordinaryFight = machine(t);
  // The apron only stars on opening night. Rehearse that drive under a late ticket.
  s.stop = 42;
  ordinaryFight.s.stop = s.stop;
  const start = s.step;
  for (const [tick, key] of [
    [110, 'R'],
    [130, 'R'],
    [150, 'P'],
    [170, 'sDown'],
    [178, 'sUp'],
  ] as const) {
    advance(start + tick - s.step - 1);
    advance(1, key);
  }
  assert.equal(s.meter.special?.footwork?.code, 'LLRR.RR');
  advance(492);
  assert.equal(s.phase, 'boss');
  const actor = cast.headliner(host.uid);
  if (!actor) throw new Error('Missing mill before finish');
  const mill = findPerformer(actor, 'mill');
  const pin = findPerformer(floor, 'feed pin');
  advance(1);
  assert.equal(s.phase, 'clear');
  assert.equal(s.step - start, 671);
  assert.equal(s.enemies.includes(host), false);
  for (let tick = 0; tick < 5; tick++) {
    assert.equal(cast.blows.held(host.uid), true);
    const nip = floor.toLocal({ x: -72, y: 5 }, mill);
    const hub = floor.toLocal({ x: 0, y: 0 }, pin);
    assert.ok(Math.hypot(nip.x - hub.x, nip.y - hub.y) < 0.01);
    advance(1);
  }
  ordinaryFight.advance(874);
  assert.equal(ordinaryFight.s.phase, 'boss');
  ordinaryFight.advance(1);
  assert.equal(ordinaryFight.s.phase, 'clear');
});
