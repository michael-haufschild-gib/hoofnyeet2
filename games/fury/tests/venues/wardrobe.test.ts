import assert from 'node:assert/strict';
import test from 'node:test';
import type { pictureOf } from '../../src/view/gear/acts';
import { wound } from '../../src/sim/combat/blast';
import { WAVES } from '../../src/sim/content/realms';
import { createFury } from '../../src/sim/sim';
import { STEP } from '../../src/sim/tuning';
import { COUNTER_FLIGHT } from '../../src/view/headliners/counter';
import { headlinerPath } from '../../src/view/players/program';
import { CONTACT_TIME } from '../../src/view/pony/strike';
import { playButtons } from '../combat/entrants';
import { bossBout, bossLaunch, firstExchange } from '../combat/late-cast';
import { findPerformer, sparringRing } from '../headliners/rehearsal';
import { stepOnce } from '../support/fury-bot';
import { isPaintedSprite, theatre } from '../support/theatre';

type Container = Parameters<typeof findPerformer>[0];
type Sprite = ReturnType<typeof pictureOf>;

function picture(layer: Container, name: string) {
  const paint = findPerformer(layer, name);
  if (!isPaintedSprite(paint)) assert.fail('No painting of ' + name);
  return paint;
}

function centre(lane: Container, sprite: Sprite) {
  const { width, height } = sprite.texture;
  return lane.toLocal(
    { x: width * (0.5 - sprite.anchor.x), y: height * (0.5 - sprite.anchor.y) },
    sprite,
  );
}

void test('a perfect return crossing half health waits for the cake before the real false teeth fly on either wing', async (t) => {
  const { cast, pony, lane, art } = sparringRing(t, 290);
  theatre(t, 864, 576);
  await art.load(headlinerPath('jaws'));
  for (const seed of [10, 11]) {
    const { s, host } = bossBout(1, seed);
    const cake = bossLaunch(s, host);
    for (let i = 0; i < 180 && cake.d > 98; i++) stepOnce(s);
    host.hp = Math.floor(host.maxHp / 2) + 1;
    const draw = () => cast.update(s, s.time, STEP, 290);
    draw();
    const boss = findPerformer(lane, 'jaws');
    const loose = findPerformer(boss, 'wardrobe malfunction');
    const tooth = picture(findPerformer(boss, 'false'), '5');
    for (const ev of playButtons(s, cake.side === 1 ? 'R' : 'L')) {
      if (ev.type === 'kick') cast.blows.expect(ev);
      if (ev.type === 'hit') cast.contact(pony, s, ev);
    }
    assert.equal(host.hp, Math.floor(host.maxHp / 2));
    const contact = s.time + CONTACT_TIME + COUNTER_FLIGHT;
    while (s.time < contact - 1e-7) {
      draw();
      assert.equal(loose.visible, false);
      stepOnce(s);
    }
    draw();
    const flying = picture(loose, 'loose false');
    assert.equal(loose.visible, true);
    assert.equal(flying.texture.width, 288);
    assert.equal(flying.texture, art.headliner('jaws')[5]);
    assert.equal(flying.texture, tooth.texture);
    assert.equal(tooth.renderable, false);
    const start = centre(lane, tooth);
    const from = centre(lane, flying);
    assert.ok(Math.hypot(from.x - start.x, from.y - start.y) < 0.001);
    for (let i = 0; i < 39; i++) stepOnce(s);
    draw();
    const top = centre(lane, flying);
    assert.ok((top.x - start.x) * host.side > 25);
    assert.ok(top.y < start.y - 75);
    assert.ok(Math.abs(top.x) < 245);
    assert.ok(Math.abs(top.x) > 162);
    const actor = cast.depart(host.uid);
    if (!actor) assert.fail('Missing exit');
    assert.equal(loose.visible, false);
    assert.equal(tooth.renderable, true);
    actor.finish(s.time);
    assert.ok(actor.parts().some((part) => part.texture === tooth.texture));
    const sheet = tooth.texture;
    actor.dispose();
    assert.equal(flying.destroyed, true);
    assert.equal(sheet.destroyed, false);
    cast.clear();
  }
});

void test('one burst at half knocks the judge’s wig off and reseats it before further hits and the finishing blow', (t) => {
  const { cast, lane } = sparringRing(t, 580);
  const { s, host } = bossBout(3);
  firstExchange(s, host);
  const draw = () => cast.update(s, s.time, STEP, 580);
  draw();
  const actor = findPerformer(lane, host.actor);
  const wig = picture(findPerformer(actor, 'wig'), '3');
  const layer = findPerformer(actor, 'wardrobe malfunction');
  const damage = Math.ceil(host.maxHp / 2);
  assert.equal(wound(s, host, damage, 'blast', 'good'), false);
  draw();
  assert.equal(wig.renderable, false);
  assert.equal(picture(layer, 'loose wig').texture, wig.texture);
  for (let i = 0; i < 126; i++) stepOnce(s);
  draw();
  assert.equal(wig.renderable, true);
  assert.equal(layer.visible, false);
  assert.equal(wound(s, host, 1, 'blast', 'good'), false);
  draw();
  assert.equal(layer.visible, false);
  assert.equal(wound(s, host, host.hp, 'kick', 'perfect'), true);
  draw();
  assert.equal(actor.destroyed, true);
});

function booking(stop: number) {
  if (stop !== 36) return bossBout(stop);
  // The regular circuit closes on the Sun. A visiting clock keeps its hammer.
  const s = createFury({ seed: 11, route: ['clock', 'farm'] });
  s.phase = 'wave';
  s.wave = WAVES - 1;
  for (let i = 0; i < 60 && !s.enemies.length; i++) stepOnce(s);
  const host = s.enemies[0];
  if (host?.actor !== 'cuckoo') assert.fail('Clock skipped its booking');
  return { s, host };
}

void test('all 37 headliners toss one readable costume piece inside the phone wing without disturbing ammunition or their partner', (t) => {
  const { cast, lane } = sparringRing(t, 290);
  const castList = new Set<string>();
  lane.position.set(160, 347);
  lane.scale.set(320 / 580);
  for (let stop = 0; stop <= 36; stop++) {
    const { s, host } = booking(stop);
    firstExchange(s, host);
    cast.update(s, s.time, STEP, 290);
    const actor = findPerformer(lane, host.actor);
    const shot = findPerformer(actor, 'loaded');
    const loose = findPerformer(actor, 'wardrobe malfunction');
    const guest = s.enemies.find((e) => e.kind === 'boss' && e !== host);
    const partner = guest && cast.headliner(guest.uid);
    castList.add(host.actor);
    const prop = loose.children.find(isPaintedSprite);
    if (!prop) assert.fail(host.actor);
    assert.ok(actor.getChildIndex(loose) < actor.getChildIndex(shot));
    assert.equal(loose.visible, false);
    host.hp = Math.floor(host.maxHp / 2);
    cast.update(s, s.time, STEP, 290);
    for (let i = 0; i < 39; i++) stepOnce(s);
    cast.update(s, s.time, STEP, 290);
    const p = centre(lane, prop);
    const width = prop.width * actor.scale.y;
    assert.equal(loose.visible, true, host.actor);
    assert.ok(width >= 97 && width < 100, host.actor + ' ' + width);
    assert.ok(p.x * host.side - width * 0.71 >= 121, host.actor);
    assert.ok(p.x * host.side + width * 0.71 <= 285, host.actor);
    assert.ok(p.y < -200 && p.y > -430, host.actor + ' ' + p.y);
    if (partner)
      assert.equal(findPerformer(partner, loose.label).visible, false);
    if (stop === 25) assert.equal(prop.label, 'loose grill');
    cast.clear();
    assert.equal(prop.destroyed, true);
  }
  assert.equal(castList.size, 37);
});

void test('a half-spent boss seen late and a lethal first blow both leave the original costume seated', (t) => {
  for (const late of [false, true]) {
    const { cast, lane } = sparringRing(t, 290);
    const { s, host } = bossBout(3);
    firstExchange(s, host);
    if (late) host.hp = 1;
    cast.update(s, s.time, STEP, 290);
    const layer = findPerformer(lane, 'wardrobe malfunction');
    const wig = picture(findPerformer(lane, 'wig'), '3');
    assert.equal(layer.visible, false);
    assert.equal(wound(s, host, host.hp, 'kick', 'good'), true);
    const leaving = cast.depart(host.uid);
    if (!leaving) assert.fail(host.actor);
    leaving.finish(s.time);
    assert.equal(layer.visible, false);
    assert.equal(wig.renderable, true);
    leaving.dispose();
  }
});

void test('reduced motion lifts the loose wheel ten units without spin lines and restores the live assembly', (t) => {
  const { cast, lane } = sparringRing(t, 290);
  const { s, host } = bossBout(0);
  firstExchange(s, host);
  cast.motion = 'reduced';
  cast.update(s, s.time, STEP, 290);
  const layer = findPerformer(lane, 'wardrobe malfunction');
  const wheel = picture(findPerformer(lane, 'wheel'), '2');
  assert.equal(wound(s, host, 3, 'blast', 'good'), false);
  cast.update(s, s.time, STEP, 290);
  for (let i = 0; i < 24; i++) stepOnce(s);
  cast.update(s, s.time, STEP, 290);
  const origin = centre(lane, wheel);
  const top = centre(lane, picture(layer, 'loose wheel'));
  assert.equal(layer.visible, true);
  assert.equal(findPerformer(layer, 'skid marks').visible, false);
  assert.ok(Math.abs(top.x - origin.x) < 0.001);
  assert.ok(Math.abs(top.y - origin.y + 10) < 0.01);
  for (let i = 0; i < 24; i++) stepOnce(s);
  cast.update(s, s.time, STEP, 290);
  assert.equal(layer.visible, false);
  assert.equal(wheel.renderable, true);
});

void test('the late Claw loses its pants and fires its second round through the Postmaster’s flying letter', (t) => {
  const { cast, lane } = sparringRing(t, 290);
  const { s, host } = bossBout(27);
  const guest = s.enemies.find((e) => e.kind === 'boss' && e !== host);
  if (!guest) assert.fail('Missing Claw');
  bossLaunch(s, guest);
  const draw = () => cast.update(s, s.time, STEP, 290);
  draw();
  const post = findPerformer(lane, 'postmaster');
  const claw = findPerformer(lane, 'claw');
  const load = findPerformer(claw, 'loaded');
  const pants = picture(findPerformer(claw, 'pants'), '4');
  const parcel = findPerformer(post, 'wardrobe malfunction');
  const prank = findPerformer(claw, 'wardrobe malfunction');
  for (const e of [host, guest]) e.hp = Math.floor(e.maxHp / 2);
  draw();
  assert.equal(parcel.visible, true);
  assert.equal(prank.visible, true);
  assert.equal(pants.renderable, false);
  assert.equal(picture(prank, 'loose pants').tint, pants.tint);
  assert.equal(picture(parcel, 'loose letter').parent, parcel);
  while (s.step < 263) stepOnce(s);
  draw();
  assert.equal(load.visible, true);
  const tip = lane.toLocal({ x: 0, y: 0 }, load);
  const shot = stepOnce(s).find((ev) => ev.type === 'shot');
  if (shot?.type !== 'shot') assert.fail('Missing second Claw shot');
  assert.equal(shot.owner, guest.uid);
  cast.fire(s, shot.owner, shot.uid);
  cast.enter(s, shot.uid, 290);
  draw();
  const round = cast.where(shot.uid);
  if (!round) assert.fail('Lost the round');
  assert.equal(load.visible, false);
  assert.ok(Math.hypot(tip.x - round.x, tip.y - round.y) < 0.001);
  const retired = cast.depart(host.uid);
  if (!retired) assert.fail(host.actor);
  assert.equal(parcel.visible, false);
  assert.equal(prank.visible, true);
  assert.equal(pants.renderable, false);
  retired.dispose();
});
