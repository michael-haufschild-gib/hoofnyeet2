import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { tapFury } from '../../src/sim/sim';
import { STEP, STRIKE } from '../../src/sim/tuning';
import type { Side } from '../../src/sim/types/types';
import { Headliner } from '../../src/view/headliners/headliner';
import { CastMember } from '../../src/view/players/member';
import { bossBout, loadBarrel } from '../combat/late-cast';
import { theatre } from '../support/theatre';
import { shaderCanvas } from '../support/shader-canvas';
import { stepOnce } from '../support/fury-bot';
import { findPerformer, rehearseOpening, sparringRing } from './rehearsal';

void test('the spinning detonator rides the live lifting joint and locks on the same frame as the two throws', (t) => {
  const cast = rehearseOpening(t);
  for (const stop of [14, 19, 22, 28, 55]) {
    const { s, player, body, play, arc } = cast(stop, 11, 290);
    const group = findPerformer(body, 'backfire fuse');
    const star = findPerformer(group, 'spark');
    s.meter.weapon = 'nuke';
    play(0.52);
    assert.equal(group.visible, false);
    s.meter.armed = true;
    for (const p of [0.52, 0.69, 0.71, 0.87, 0.99]) {
      s.time = arc.at + arc.span * p;
      play(p);
      assert.equal(group.visible, true);
      assert.equal(star.visible, p > 0.7);
      assert.equal(group.x, player.muzzle.x);
      assert.equal(group.y, player.muzzle.y);
      const wire = findPerformer(group, 'lead');
      const disc = findPerformer(group, 'detonator');
      const joint = wire.toGlobal({ x: 0, y: 50 });
      const target = disc.toGlobal({ x: 0, y: 0 });
      assert.ok(Math.hypot(joint.x - target.x, joint.y - target.y) < 0.001);
    }
    player.fire(s.time);
    assert.equal(group.visible, false);
  }
});

function ghost(t: TestContext, loaded = false) {
  shaderCanvas(t);
  const art = theatre(t);
  const { s } = bossBout(55);
  const e = s.enemies[1];
  if (!e) assert.fail('no returning boss');
  if (loaded) loadBarrel(e);
  const ticket = new CastMember(art, s, e, true);
  const actor = ticket.player;
  if (!(actor instanceof Headliner)) assert.fail('no guest rig');
  t.after(() => {
    actor.dispose();
    ticket.shadow.destroy({ context: true });
  });
  return { s, e, ticket, actor };
}

void test('the real level 56 guest shows its nuke target without inventing a loaded round', (t) => {
  const { cast } = sparringRing(t, 290);
  const { s } = bossBout(55);
  const guest = s.enemies[1];
  if (!guest || guest.path.type !== 'arc') assert.fail('no second cook');
  assert.equal(guest.actor, 'codfish');
  assert.equal(guest.bout?.kind, 'pan');
  assert.equal(guest.ammo, 0);
  const at = guest.path.at + guest.path.span * 0.9;
  cast.update(s, at, 0, 290);
  const body = cast.headliner(guest.uid);
  if (!body) assert.fail('no mounted glove');
  assert.equal(
    findPerformer(body, 'glove').getChildByLabel('0')?.getGlobalTint(),
    0xb2ed9b,
  );
  const target = findPerformer(body, 'backfire fuse');
  assert.equal(target.visible, false);
  s.meter.weapon = 'nuke';
  s.meter.armed = true;
  s.time = at;
  cast.update(s, at, 0, 290);
  assert.equal(target.visible, true);
  assert.equal(findPerformer(target, 'spark').visible, true);
  assert.equal(findPerformer(body, 'loaded').visible, false);
});

void test('a staged armed Cod wears a green glove with clear eyes, live captives and a brass fuse', (t) => {
  const { s, e, ticket, actor } = ghost(t, true);
  if (e.path.type !== 'arc') assert.fail('no returning boss');
  ticket.place(s, e, e.path.at + e.path.span * 0.41, 290);
  const glove = findPerformer(actor.view, 'glove');
  const face = findPerformer(actor.view, 'cod');
  assert.equal(glove.getChildByLabel('0')?.getGlobalTint(), 0xb2ed9b);
  assert.equal(face.getChildByLabel('2')?.getGlobalTint(), 0xffffff);
  const pig = findPerformer(glove, 'flexPig');
  assert.equal(pig.visible, true);
  assert.equal(pig.getGlobalTint(), 0xffffff);
  ticket.place(s, e, e.path.at + e.path.span * 0.65, 290);
  const guppy = findPerformer(glove, 'guppy');
  assert.equal(guppy.visible, true);
  assert.equal(guppy.getGlobalTint(), 0xffffff);
  s.time = e.path.at + e.path.span * 0.9;
  s.meter.weapon = 'nuke';
  s.meter.armed = true;
  ticket.place(s, e, s.time, 290);
  assert.equal(glove.getChildByLabel('0')?.getGlobalTint(), 0xb2ed9b);
  assert.equal(actor.view.tint, 0xffffff);
  for (const label of ['backfire fuse', 'loaded', 'last curl']) {
    const item = findPerformer(ticket.sprite, label);
    assert.equal(item.visible, true, label);
    assert.equal(item.getGlobalTint(), 0xffffff, label);
  }
});

void test('Cod warns through the green glove, swings the second handle to the hoof and draws it back', (t) => {
  const { cast, pony } = sparringRing(t, 290);
  const { s } = bossBout(55);
  const e = s.enemies[1];
  if (e?.actor !== 'codfish' || e.bout?.kind !== 'pan')
    assert.fail('no returning cook');
  function until(reached: () => boolean) {
    for (let i = 0; i < 360 && !reached(); i++) {
      for (const ev of stepOnce(s))
        if (ev.type === 'hurt' || ev.type === 'bonk') cast.contact(pony, s, ev);
      cast.update(s, s.time, STEP, 290);
    }
    assert.ok(reached(), 'missing pan pose at tick ' + s.step);
  }
  function draw(time: number) {
    until(() => s.time + STEP > time);
    assert.ok(s.time <= time);
    cast.update(s, time, 0, 290);
  }
  draw(s.time);
  const body = cast.headliner(e.uid);
  if (!body) assert.fail('no mounted glove');
  const glove = findPerformer(body, 'glove').getChildByLabel('0');
  const eye = findPerformer(body, 'cod').getChildByLabel('2');
  const pan = findPerformer(body, 'cooking lesson');
  const grip = findPerformer(pan, 'hot handle');
  assert.equal(pan.visible, false);
  until(() => e.path.type === 'lunge');
  if (e.path.type !== 'lunge') assert.fail('no guest charge');
  const drive = e.at - e.path.span;
  draw(drive - 0.01);
  const ready = grip.getGlobalPosition().x;
  assert.equal(pan.visible, true);
  assert.equal(grip.visible, true);
  assert.equal(glove?.getGlobalAlpha(), 1);
  assert.ok(e.side * ready > STRIKE);
  assert.equal(glove?.getGlobalTint(), 0xe0ffbd);
  assert.equal(eye?.getGlobalTint(), 0xffffff);
  draw(drive + 0.01);
  assert.equal(glove?.getGlobalTint(), 0xb2ed9b);
  draw(e.at);
  assert.equal(pan.visible, true);
  assert.equal(grip.getGlobalAlpha(), 1);
  assert.ok(Math.abs(grip.getGlobalPosition().x - e.side * STRIKE) < 0.01);
  assert.equal(glove?.getGlobalTint(), 0xb2ed9b);
  until(() => e.path.type === 'hold' && !!e.shove);
  assert.equal(glove?.getGlobalTint(), 0xb2ed9b);
  assert.equal(eye?.getGlobalTint(), 0xffffff);
  until(() => !e.shove);
  assert.equal(e.path.type, 'lunge');
  assert.ok(Math.abs(grip.getGlobalPosition().x - ready) < 0.01);
  assert.equal(glove?.getGlobalTint(), 0xe0ffbd);
});

function reverse(side: Side): Side {
  return side === 1 ? -1 : 1;
}

void test('a lethal blast lights the held shot and both splash and a surviving direct hit only smoke', (t) => {
  const cast = rehearseOpening(t);
  for (const [stop, direct, lethal] of [
    [19, true, true],
    [55, true, false],
    [55, false, false],
  ] as const) {
    const { s, e, player, body, arc } = cast(stop, 11, 360);
    const group = findPerformer(body, 'backfire fuse');
    s.meter.weapon = 'nuke';
    s.meter.armed = true;
    tapFury(s, direct ? e.side : reverse(e.side));
    for (let i = 0; i < arc.span * 120; i++) stepOnce(s);
    player.update(s, e, s.time);
    assert.equal(group.visible, true);
    assert.equal(findPerformer(group, 'wick').visible, lethal);
    assert.equal(findPerformer(group, 'sizzle').visible, !lethal);
    if (lethal) player.finish(s.time);
    else player.fire(s.time);
    assert.equal(group.visible, false);
  }
});
