import assert from 'node:assert/strict';
import test from 'node:test';
import { realmAt, standardRoute } from '../../src/sim/content/realms';
import type { ActorId } from '../../src/sim/content/roster';
import { GUESTS } from '../../src/sim/gear/tourists';
import { CastMember } from '../../src/view/players/member';
import { Blows } from '../../src/view/players/impact';
import { PonyView } from '../../src/view/pony-view';
import { MountedMob } from '../../src/view/riders/mob';
import { Crowd } from '../../src/view/arena/crowd';
import { Litter } from '../../src/view/arena/litter';
import { marchingSheep } from '../combat/entrants';
import { bossBout } from '../combat/late-cast';
import { findPerformer, rehearseOpening } from '../headliners/rehearsal';
import { theatre } from '../support/theatre';
import { letteringCanvas } from '../support/lettering';

const ROUTE = standardRoute();

void test('every patient in Toe Tag Alps wears one breathing mask on a moving feature through both approach and retreat', async (t) => {
  const art = theatre(t);
  await art.prepareStop(ROUTE, 15);
  const realm = realmAt(ROUTE, 15);
  const { s } = bossBout(15);
  const e = marchingSheep(s, s.time + 1, -1);
  const company: ActorId[] = [
    ...Object.values(realm.cast).flat(),
    ...GUESTS[realm.id],
    'gloveYeti',
    'piggy',
    'biggles',
    'brunnhilde',
    'tnt',
    'smooch',
    'rescue',
    'stork',
  ];
  const dressed: ActorId[] = [];
  for (const actor of company) {
    e.actor = actor;
    const ticket = new CastMember(art, s, e, false);
    const body = ticket.sprite;
    ticket.place(s, e, s.time, 290);
    const mask = findPerformer(body, 'ward mask');
    const joint = mask.parent;
    assert.equal(body.getChildrenByLabel('ward mask', true).length, 1, actor);
    const height = mask.scale.y;
    ticket.place(s, e, s.time + 0.47, 920);
    assert.equal(mask.parent, joint);
    assert.notEqual(height, mask.scale.y, actor);
    dressed.push(actor);
    body.destroy({ children: true, context: true });
    ticket.shadow.destroy({ context: true });
  }
  assert.equal(dressed.length, 26);
});

void test('a held impact crumples the cloth, frees a masked rider and leaves a clean puppet for the next town', async (t) => {
  letteringCanvas(t);
  const art = theatre(t);
  await art.prepareCommon();
  await art.prepareStop(ROUTE, 15);
  const { s } = bossBout(15);
  const e = marchingSheep(s, s.time, 1);
  e.actor = 'officer';
  e.riders = 1;
  const target = new CastMember(art, s, e, false);
  const pony = new PonyView(art);
  const layer = new Litter().view;
  const mob = new MountedMob(art, layer);
  t.after(() => {
    mob.clear();
    layer.destroy();
    target.sprite.destroy({ children: true });
    target.shadow.destroy({ context: true });
    pony.view.destroy({ children: true });
    pony.shadow.destroy({ context: true });
  });
  const now = s.time;
  target.place(s, e, now, 290);
  mob.place(e, s.stop, target, now, 290);
  mob.update(now, 290);
  const rider = layer.getChildAt(0);
  const head = rider.getChildAt(3);
  const loop = findPerformer(rider, 'rider mask');
  const fabric = findPerformer(target.sprite, 'ward mask');
  const normal = fabric.scale.y;
  const blows = new Blows();
  blows.land(
    target,
    target.flank(e.side),
    target.def.h,
    pony,
    { ...e, type: 'hit', grade: 'perfect' },
    now,
    true,
  );
  blows.update(now, 290);
  assert.ok(fabric.scale.y < normal * 0.7);
  blows.update(now + 0.08, 290);
  assert.ok(fabric.scale.y > normal * 0.8);
  mob.scatter(e.uid, 1, 1, now + 0.08, true);
  mob.drop(e.uid);
  mob.update(now + 0.18, 290);
  assert.equal(loop.rotation, head.rotation);
  assert.equal(loop.x, head.x);
  assert.equal(loop.y, head.y);
  mob.update(now + 1.4, 290);
  s.stop = 16;
  const sober = new CastMember(art, s, e, false);
  t.after(() => {
    sober.sprite.destroy({ children: true });
    sober.shadow.destroy({ context: true });
  });
  mob.place(e, s.stop, sober, now + 1.5, 290);
  assert.equal(layer.getChildAt(0), rider);
  assert.equal(rider.getChildByLabel('rider mask'), null);
});

void test('the portraitist throws a masked stamp and the same elastic stays on its jaw after release', async (t) => {
  const art = theatre(t);
  await art.prepareStop(ROUTE, 15);
  const { s } = bossBout(15);
  const e = marchingSheep(s, s.time, 1);
  e.kind = 'thrower';
  e.actor = 'portraitist';
  const host = new CastMember(art, s, e, false);
  const released = host.pitch?.fire(e, s.time, 0);
  if (!released) assert.fail('missing stamp at release');
  const cloth = findPerformer(released.part.view, 'ward mask');
  const round = marchingSheep(s, s.time, 1);
  round.kind = 'shot';
  round.actor = 'stamp';
  const ammo = new CastMember(art, s, round, false, released.part);
  t.after(() => {
    for (const member of [host, ammo]) {
      member.sprite.destroy({ children: true });
      member.shadow.destroy({ context: true });
    }
  });
  assert.equal(ammo.cover, cloth);
  assert.equal(cloth.parent?.label, 'choppers');
  assert.equal(ammo.sprite.getChildrenByLabel('ward mask', true).length, 1);
});

void test('Doctor Frostbite keeps his surgical mask below his monocle while his skate mauls an already masked goose', (t) => {
  const cast = rehearseOpening(t);
  const { body, play } = cast(15, 11, 290);
  play(0.32);
  assert.equal(
    findPerformer(body, 'ice').getChildByLabel('ward mask')?.visible,
    true,
  );
  assert.equal(
    findPerformer(body, 'snob').getChildByLabel('ward mask')?.visible,
    true,
  );
  play(0.97);
  assert.equal(
    findPerformer(body, 'ice').getChildByLabel('ward mask')?.parent?.label,
    'ice',
  );
  const neighbor = cast(16, 11, 290);
  neighbor.play(0.32);
  assert.equal(neighbor.body.getChildrenByLabel('ward mask', true).length, 0);
});

void test('a spectator knocked from the Alps leaves no mask behind when its seat or the entire venue changes', async (t) => {
  letteringCanvas(t);
  const art = theatre(t);
  await art.prepareCommon();
  await art.prepareStop(ROUTE, 15);
  const crowd = new Crowd(art);
  t.after(() => crowd.view.destroy({ children: true, context: true }));
  const frame = {
    time: 0.93,
    dt: 0,
    half: 238,
    edge: 230,
    scroll: 0,
    phase: 0.42,
  };
  crowd.setRealm('morgue');
  crowd.update(frame);
  const wearing = () =>
    crowd.view.getChildrenByLabel('ward mask', true).filter((m) => m.visible)
      .length;
  const before = wearing();
  assert.ok(before >= 5);
  assert.equal(crowd.knock(0, -1), true);
  assert.equal(wearing(), before - 1);
  crowd.setRealm('office');
  crowd.update(frame);
  assert.equal(wearing(), 0);
});
