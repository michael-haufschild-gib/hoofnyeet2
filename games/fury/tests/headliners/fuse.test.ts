import assert from 'node:assert/strict';
import test from 'node:test';
import { tapFury } from '../../src/sim/sim';
import type { Side } from '../../src/sim/types/types';
import { Headliner } from '../../src/view/headliners/headliner';
import { CastMember } from '../../src/view/players/member';
import { bossBout } from '../combat/late-cast';
import { theatre } from '../support/theatre';
import { shaderCanvas } from '../support/shader-canvas';
import { stepOnce } from '../support/fury-bot';
import { findPerformer, rehearseOpening } from './rehearsal';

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

void test('the visiting corpse keeps its green coat without tinting the live charge or brass fuse', (t) => {
  shaderCanvas(t);
  const art = theatre(t);
  const { s } = bossBout(55);
  const e = s.enemies[1];
  if (!e || e.path.type !== 'arc') assert.fail('no returning boss');
  const ticket = new CastMember(art, s, e, true);
  const actor = ticket.player;
  if (!(actor instanceof Headliner)) assert.fail('no guest rig');
  t.after(() => {
    actor.dispose();
    ticket.shadow.destroy({ context: true });
  });
  s.time = e.path.at + e.path.span * 0.9;
  s.meter.weapon = 'nuke';
  s.meter.armed = true;
  ticket.place(s, e, s.time, 290);
  assert.equal(actor.costume.tint, 0xb2ed9b);
  assert.equal(actor.view.tint, 0xffffff);
  assert.equal(findPerformer(ticket.sprite, 'backfire fuse').visible, true);
  assert.equal(findPerformer(ticket.sprite, 'loaded').visible, true);
});

function reverse(side: Side): Side {
  return side === 1 ? -1 : 1;
}

void test('a direct blast lights the held shot through recoil while splash only smokes until release', (t) => {
  const cast = rehearseOpening(t);
  for (const direct of [false, true]) {
    const { s, e, player, body, arc } = cast(55, 11, 360);
    const group = findPerformer(body, 'backfire fuse');
    s.meter.weapon = 'nuke';
    s.meter.armed = true;
    tapFury(s, direct ? e.side : reverse(e.side));
    for (let i = 0; i < arc.span * 120; i++) stepOnce(s);
    player.update(s, e, s.time);
    assert.equal(group.visible, true);
    assert.equal(findPerformer(group, 'wick').visible, direct);
    assert.equal(findPerformer(group, 'sizzle').visible, !direct);
    if (direct) player.finish(s.time);
    else player.fire(s.time);
    assert.equal(group.visible, false);
  }
});
