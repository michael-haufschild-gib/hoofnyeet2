import assert from 'node:assert/strict';
import test, { before, type TestContext } from 'node:test';
import { bookRoadshow } from '../../src/view/players/booking';
import { FakeBitmap } from '../../../../packages/testkit/src/index';
import { knockBack, placeEnemy } from '../../src/sim/combat/paths';
import type { ActorId } from '../../src/sim/content/roster';
import { createFury } from '../../src/sim/sim';
import type { Side } from '../../src/sim/types/types';
import { Litter } from '../../src/view/arena/litter';
import { FuryArt } from '../../src/view/art';
import { Blows } from '../../src/view/players/impact';
import { CastMember } from '../../src/view/players/member';
import { costumePath } from '../../src/view/players/program';
import { PonyView } from '../../src/view/pony-view';
import { MountedMob } from '../../src/view/riders/mob';
import { marchingSheep } from '../combat/entrants';
import { shaderCanvas } from '../support/shader-canvas';

before(() => bookRoadshow());

function ring(t: TestContext) {
  const art = new FuryArt();
  const layer = new Litter().view;
  const mob = new MountedMob(art, layer);
  const s = createFury({ seed: 11 });
  s.phase = 'wave';
  const sheep = (
    side: Side,
    n: number,
    stop = 24,
    actor: ActorId = 'sheep',
  ) => {
    const e = marchingSheep(s, 2, side);
    e.riders = n;
    e.actor = actor;
    const member = new CastMember(art, s, e, false);
    function draw(time: number, span = 290) {
      s.time = time;
      placeEnemy(e, time);
      member.place(s, e, time, span);
      mob.place(e, stop, member, time, span);
      mob.update(time, span);
    }
    t.after(() => {
      member.sprite.destroy();
      member.shadow.destroy({ context: true });
    });
    return { e, member, draw };
  };
  t.after(() => {
    mob.clear();
    assert.equal(layer.children.length, 0);
    layer.destroy();
    art.dispose();
  });
  return { art, layer, mob, sheep };
}

void test('riders track the bent lane, a shove and the return to the flat on either flank', (t) => {
  for (const side of [-1, 1] as const) {
    const { sheep, layer, mob } = ring(t);
    const { e, member, draw } = sheep(side, 6);
    draw(0);
    assert.equal(layer.children.length, 0);
    draw(0.35);
    assert.equal(layer.children.length, 6);
    assert.ok(Math.abs(e.x) - Math.abs(member.x) > 190);
    const first = layer.getChildAt(0);
    const width = first.scale.x;
    for (let i = 0; i < 140; i++) {
      const time = 0.36 + i / 60;
      if (i === 70) knockBack(e, time, e.at + 0.6);
      draw(time);
      const rear = side * (first.x - member.x);
      assert.ok(rear > 3 && rear < 32);
      assert.ok(first.y - member.y < -27 && first.y - member.y > -72);
      assert.equal(first.scale.x, width);
      assert.equal(Math.sign(first.scale.x), side);
      assert.ok(first.zIndex < member.sprite.zIndex);
    }
    assert.ok(Math.abs(member.x) < 100);
    mob.drop(e.uid);
    assert.equal(layer.children.length, 0);
  }
});

void test('the three costumes on every page swing their arms independently and expose the matching scream at the shoe', async (t) => {
  const { art, sheep, layer, mob } = ring(t);
  t.mock.method(globalThis, 'fetch', async () => new Response('paint'));
  const previous = Object.getOwnPropertyDescriptor(
    globalThis,
    'createImageBitmap',
  );
  Object.defineProperty(globalThis, 'createImageBitmap', {
    configurable: true,
    value: () => Promise.resolve(new FakeBitmap(576, 432)),
  });
  t.after(() => {
    if (previous)
      Object.defineProperty(globalThis, 'createImageBitmap', previous);
    else Reflect.deleteProperty(globalThis, 'createImageBitmap');
  });
  for (const [stop, page] of [
    [6, 'bailiffs'],
    [12, 'probate'],
    [24, 'eggheads'],
    [36, 'bailiffs'],
  ] as const) {
    await art.load(costumePath(page));
    const { e, draw } = sheep(1, 3, stop);
    draw(0.88);
    const turns = layer.children.map((c) => c.getChildAt(2).rotation);
    assert.equal(new Set(turns).size, 3);
    const faces = layer.children.map((c) => c.getChildAt(3));
    for (const [seat, head] of faces.entries()) {
      if (!('texture' in head)) throw new Error('missing rider face');
      const portrait = art.cutout(page, 4 * ((e.uid + seat) % 3) + 1);
      assert.equal(portrait.width, 144);
      assert.equal(head.texture, portrait);
    }
    draw(1.92);
    for (const [seat, head] of faces.entries()) {
      if (!('texture' in head)) throw new Error('missing scream');
      assert.equal(
        head.texture,
        art.cutout(page, 4 * ((e.uid + seat) % 3) + 3),
      );
      assert.notEqual(
        layer.getChildAt(seat).getChildAt(2).rotation,
        turns[seat],
      );
    }
    mob.drop(e.uid);
  }
});

void test('the riding crew keep their arms in their sleeves and heads in their collars through a soft launch', (t) => {
  const { sheep, layer, mob } = ring(t);
  const { e, draw } = sheep(-1, 3, 12);
  function check() {
    assert.equal(layer.children.length, 3);
    for (const rider of layer.children) {
      const coat = rider.getChildAt(1);
      const arm = coat.toLocal(rider.getChildAt(2).position, rider);
      const head = coat.toLocal(rider.getChildAt(3).position, rider);
      assert.ok(arm.x > 39 && arm.x < 50 && arm.y < -10 && arm.y > -24);
      assert.ok(Math.abs(head.x) < 16 && head.y < -38 && head.y > -54);
    }
  }
  for (const time of [0.86, 1.67, 1.96]) {
    draw(time);
    check();
  }
  mob.scatter(e.uid, 3, -1, 1.96, false);
  mob.drop(e.uid);
  for (let i = 0; i < 24; i++) {
    mob.update(1.96 + i / 120, 640);
    check();
  }
});

void test('the held blow squeezes all riders before two releases on one draw peel the top four and leave two gripping', (t) => {
  shaderCanvas(t);
  const { art, sheep, layer, mob } = ring(t);
  const { e, member, draw } = sheep(1, 6);
  const pony = new PonyView(art);
  t.after(() => {
    pony.view.destroy({ children: true });
    pony.shadow.destroy({ context: true });
  });
  draw(2);
  const blows = new Blows();
  const front = layer.getChildAt(0);
  const rear = layer.getChildAt(5);
  const width = front.scale.x;
  blows.land(
    member,
    member.flank(e.side),
    member.def.h,
    pony,
    { ...e, type: 'hit', grade: 'perfect' },
    2,
    true,
  );
  blows.after(e.uid, () => {
    mob.scatter(e.uid, 1, 1, 2.06, false);
    mob.scatter(e.uid, 3, 1, 2.06, true);
    e.riders = 2;
  });
  blows.update(2.007, 290);
  mob.update(2.007, 290);
  for (const rider of layer.children) assert.ok(rider.scale.x < 0.8 * width);
  const origin = [rear.x, rear.y];
  blows.update(2.06, 290);
  draw(2.06);
  assert.deepEqual([rear.x, rear.y], origin);
  assert.equal(front.scale.x, width);
  draw(2.2);
  assert.ok(rear.x > front.x + 40 && rear.y < front.y - 35);
  assert.equal(layer.children.length, 6);
  mob.drop(e.uid);
  assert.equal(layer.children.length, 4);
  assert.equal(front.parent, null);
  mob.update(3.3, 290);
  assert.equal(layer.children.length, 0);
});

void test('five simultaneous six-up launches retire the oldest six and reuse bodies after the last bounce', (t) => {
  const { sheep, mob, layer } = ring(t);
  for (let i = 0; i < 5; i++) {
    const { e, draw } = sheep(1, 6);
    draw(2);
    mob.scatter(e.uid, 6, 1, 2, true);
    mob.drop(e.uid);
  }
  assert.equal(layer.children.length, 24);
  const bodies = new Set(layer.children);
  mob.update(2.18, 640);
  assert.equal(layer.children.length, 24);
  assert.equal(new Set(layer.children.map((c) => c.rotation)).size, 24);
  mob.update(3.4, 640);
  assert.equal(layer.children.length, 0);
  const { e, draw } = sheep(-1, 6);
  draw(2);
  for (const c of layer.children) {
    assert.equal(bodies.has(c), true);
    assert.equal(c.alpha, 1);
    assert.equal(Math.sign(c.scale.x), -1);
    assert.equal(c.getChildAt(0).visible, false);
  }
  mob.scatter(e.uid, 2, -1, 2, true);
  mob.clear();
  for (const body of bodies) assert.equal(body.destroyed, true);
});

void test('a hard launch from the left keeps every painted joint in place at release and reaches the same poses across a hitch', (t) => {
  const sample = (steps: number) => {
    const { sheep, mob, layer } = ring(t);
    const { e, draw } = sheep(-1, 6);
    draw(2);
    function pose() {
      return layer.children.flatMap((c) => [
        c.x,
        c.y,
        c.scale.x,
        c.scale.y,
        c.rotation,
        ...c.children
          .slice(1)
          .flatMap((part) => [part.x, part.y, part.rotation]),
      ]);
    }
    const held = pose();
    mob.scatter(e.uid, 6, -1, 2, true);
    mob.drop(e.uid);
    mob.update(2, 460);
    for (const [i, v] of pose().entries())
      assert.ok(Math.abs(v - (held[i] ?? 0)) < 1e-9);
    for (let i = 1; i <= steps; i++) mob.update(2 + (0.2 * i) / steps, 460);
    assert.equal(layer.children.length, 6);
    for (const c of layer.children) assert.ok(c.x < -101 && c.y < -55);
    return pose();
  };
  assert.deepEqual(sample(1), sample(16));
});

void test('a porter leaving the camera stops drawing the whole pile and cannot launch stale riders on a reused ticket', (t) => {
  const { sheep, mob, layer } = ring(t);
  const { e, member, draw } = sheep(1, 3);
  draw(2);
  const first = layer.getChildAt(0);
  member.sprite.x = 540;
  mob.update(2.01, 290);
  assert.equal(first.visible, false);
  mob.scatter(e.uid, 3, 1, 2.01, true);
  assert.equal(layer.children.length, 0);
  const next = sheep(-1, 1);
  next.e.uid = e.uid;
  next.draw(1.8);
  assert.equal(layer.children.length, 1);
  const fresh = layer.getChildAt(0);
  assert.equal(fresh.visible, true);
  assert.equal(fresh.scale.x < 0, true);
  next.e.riders = 0;
  next.draw(1.9);
  assert.equal(layer.children.length, 0);
});

void test('riders follow the lid of the opening cloche and mirror its whole swing on the opposite flank', (t) => {
  const a = ring(t),
    b = ring(t);
  const right = a.sheep(1, 4, 12, 'cloche'),
    left = b.sheep(-1, 4, 12, 'cloche');
  const travel: number[] = [];
  for (let frame = 0; frame < 70; frame++) {
    const at = 0.9 + frame / 60;
    right.draw(at, 460);
    left.draw(at, 460);
    const r = a.layer.getChildAt(0),
      l = b.layer.getChildAt(0);
    travel.push(r.x - right.member.x);
    assert.ok(Math.abs(r.x + l.x) < 0.001);
    assert.ok(Math.abs(r.y - l.y) < 0.001);
    assert.ok(r.y < right.member.y - 35);
  }
  assert.ok(Math.max(...travel) - Math.min(...travel) > 60);
});
