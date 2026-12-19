import assert from 'node:assert/strict';
import test from 'node:test';
import { shoeTip } from './shoe-tip';
import { STEP } from '../../src/sim/tuning';
import { marchingSheep } from '../combat/entrants';
import { contactStage } from '../support/contacts';

void test('cleaving a flying tooth on a direct hit keeps the heel on Doctor Frostbite through a 30 Hz draw', (t) => {
  const { s, cast, draw, advance, pony } = contactStage(t);
  s.mods.cleave = true;
  const boss = marchingSheep(s, STEP, 1);
  boss.actor = 'frostbite';
  boss.kind = 'boss';
  boss.hp = 8;
  boss.path = { type: 'lunge', d: 234, span: 0.72 };
  const tooth = marchingSheep(s, STEP + 0.07, 1);
  tooth.actor = 'toeTeeth';
  tooth.kind = 'shot';
  tooth.owner = boss.uid;
  draw();
  const contacts = advance('R').flatMap((e) =>
    e.type === 'hit' && e.uid === boss.uid ? [e.returned] : [],
  );
  assert.deepEqual(contacts, [undefined, tooth.uid]);
  for (let i = 0; i < 3; i++) advance();
  draw();
  const heel = shoeTip(pony, 1);
  const hit = cast.blows.point(boss.uid);
  assert.ok(hit && hit.x > 0);
  assert.ok(Math.hypot(hit.x - heel.x, hit.y - heel.y) < 0.01);
});

void test('six riders follow the crushed sheep through the hold then leave its shoulder together even after a hitch', (t) => {
  const { s, actors, cast, draw, advance } = contactStage(t);
  s.stop = 52;
  const sheep = marchingSheep(s, STEP, 1);
  sheep.riders = 6;
  draw();
  const gang = actors.getChildrenByLabel('rider');
  assert.equal(gang.length, 6);
  const spill = advance('R').find((ev) => ev.type === 'scatter');
  assert.equal(spill?.count, 6);
  for (let i = 0; i < 9; i++) advance();
  draw();
  assert.equal(cast.blows.held(sheep.uid), true);
  const origins = gang.map((r) => [r.x, r.y]);
  for (let i = 0; i < 8; i++) advance();
  draw();
  assert.equal(cast.where(sheep.uid), null);
  assert.deepEqual(
    gang.map((r) => [r.x, r.y]),
    origins,
  );
  for (let i = 0; i < 5; i++) advance();
  draw();
  for (const [i, r] of gang.entries()) {
    const [x, y] = origins[i] ?? [];
    assert.ok(x !== undefined && y !== undefined && r.x > x && r.y < y);
  }
  for (let i = 0; i < 250; i++) advance();
  draw();
  assert.equal(actors.getChildrenByLabel('rider').length, 0);
});

void test('a glancing hoof sends only four passengers flying and leaves the fifth moving with its leader', (t) => {
  const { s, actors, cast, draw, advance } = contactStage(t);
  s.stop = 42;
  const sheep = marchingSheep(s, STEP + 0.13, -1);
  sheep.hard = true;
  sheep.riders = 5;
  draw();
  const gang = actors.getChildrenByLabel('rider');
  assert.equal(gang.length, 5);
  advance('L');
  draw();
  for (let i = 0; i < 12; i++) advance();
  draw();
  assert.equal(cast.blows.held(sheep.uid), false);
  assert.equal(actors.getChildrenByLabel('rider').length, 5);
  s.time += 2;
  draw();
  assert.deepEqual(
    actors.getChildrenByLabel('rider').map((r) => r.uid),
    [gang[0]?.uid],
  );
});

void test('an early Yeet drives the actual shoe into the running fleece and releases the same squashed actor after six ticks', (t) => {
  const { s, cast, draw, advance, actors, pony } = contactStage(t);
  const sheep = marchingSheep(s, STEP + 0.16, 1);
  draw();
  const wool = actors.children.find((c) => c.label === 'sheep' && c.x > 0);
  if (!wool) throw new Error('No wool');
  const wide = Math.abs(wool.scale.x);
  const events = advance('R');
  assert.equal(events.find((e) => e.type === 'hit')?.grade, 'good');
  draw();
  assert.ok(Math.abs(wool.scale.x) < 0.87 * wide);
  assert.ok(wool.scale.y > wide);
  for (let i = 0; i <= 6; i++) {
    if (i) {
      advance();
      draw();
    }
    const foot = shoeTip(pony, 1);
    const impact = cast.blows.point(sheep.uid);
    if (!impact) throw new Error('Contact vanished at ' + i);
    assert.ok(Math.hypot(foot.x - impact.x, foot.y - impact.y) < 0.01);
    assert.ok(foot.x > 90 && foot.x <= 124 && foot.x < wool.x);
    assert.ok(wool.zIndex < pony.view.zIndex);
    assert.equal(wool.parent, actors);
  }
  advance();
  draw();
  assert.equal(wool.destroyed, true);
  assert.equal(cast.where(sheep.uid), null);
});

void test('a kill three ticks before death releases the casket and lets the killer bounce as the field stands still', (t) => {
  const { s, cast, draw, advance } = contactStage(t);
  const victim = marchingSheep(s, 60 * STEP, 1);
  victim.actor = 'casket';
  const killer = marchingSheep(s, 31 * STEP, -1);
  const other = marchingSheep(s, 117 * STEP, -1);
  for (let tick = 1; tick < 60; tick++) advance();
  s.pony.hearts = 1;
  s.pony.mendAt = s.time + 6;
  draw();
  const kick = advance('R');
  assert.equal(kick.find((ev) => ev.type === 'kill')?.uid, victim.uid);
  draw();
  for (let i = 0; i < 3; i++) advance();
  draw();
  assert.equal(s.phase, 'dead');
  const when = s.time;
  const waiting = cast.where(other.uid);
  for (let i = 0; i < 12; i++) cast.update(s, when, 0, 340);
  assert.equal(cast.blows.held(victim.uid), true);
  assert.equal(cast.blows.held(killer.uid), true);
  cast.update(s, when, 4 * STEP, 340);
  assert.equal(cast.where(victim.uid), null);
  assert.equal(cast.blows.held(killer.uid), true);
  for (let i = 0; i < 8; i++) cast.update(s, when, 4 * STEP, 340);
  assert.equal(cast.blows.busy(killer.uid), false);
  assert.equal(cast.where(killer.uid), null);
  assert.deepEqual(cast.where(other.uid), waiting);
  assert.equal(s.time, when);
});

void test('simultaneous kicks at opposite heights keep both shoes planted across a 30 Hz frame', (t) => {
  const { s, cast, draw, advance, pony } = contactStage(t);
  const left = marchingSheep(s, 0.16, -1),
    right = marchingSheep(s, 0.1, 1);
  left.kind = 'flyer';
  left.path = { type: 'swoop' };
  draw();
  const events = advance('L', 'R');
  assert.equal(events.filter((e) => e.type === 'hit').length, 2);
  advance();
  advance();
  advance();
  draw();
  for (const e of [left, right]) {
    const foot = shoeTip(pony, e.side);
    const target = cast.blows.point(e.uid);
    if (!target) throw new Error('No contact');
    assert.ok(Math.hypot(foot.x - target.x, foot.y - target.y) < 0.01);
  }
  assert.ok(shoeTip(pony, -1).y < shoeTip(pony, 1).y - 16);
});

void test('the assailant that costs a heart stays against Buttercup for her flinch before it recoils', (t) => {
  const { s, cast, draw, advance } = contactStage(t);
  const victim = marchingSheep(s, STEP, 1);
  draw();
  let hurt = 0;
  for (let i = 0; i < 33 && !hurt; i++) {
    const events = advance();
    draw();
    if (events.some((ev) => ev.type === 'hurt')) hurt++;
  }
  assert.equal(hurt, 1);
  assert.equal(s.enemies.includes(victim), false);
  const touch = cast.blows.point(victim.uid);
  if (!touch) throw new Error('Already disappeared');
  assert.ok(touch.x >= 29 && touch.x <= 65);
  assert.ok(touch.y < -36);
  advance();
  advance();
  advance();
  advance();
  draw();
  assert.equal(
    cast.where(victim.uid)?.h,
    cast.where(s.enemies[0]?.uid ?? -1)?.h,
  );
  for (let i = 0; i < 40; i++) advance();
  draw();
  assert.equal(cast.where(victim.uid), null);
});

void test('a spring that has paid out becomes the hat without restoring the destroyed face on the next frame', (t) => {
  const { s, cast, draw, advance, actors } = contactStage(t);
  const spring = marchingSheep(s, 0.15, 1);
  spring.kind = 'spring';
  spring.actor = 'graveMole';
  spring.born = -0.4;
  draw();
  const events = advance('R');
  assert.equal(events.find((e) => e.type === 'hit')?.kind, 'spring');
  assert.equal(spring.actor, 'velvetHat');
  draw();
  assert.ok(actors.children.some((e) => e.label === 'graveMole'));
  for (let i = 0; i < 11; i++) {
    advance();
    draw();
  }
  assert.equal(
    actors.children.filter((e) => e.label === 'velvetHat').length,
    1,
  );
  assert.equal(cast.blows.point(spring.uid), undefined);
});

void test('a bouncing tank taken by a splash cannot hand its recoil to the ragdoll or access a destroyed pose', (t) => {
  const { s, cast, draw, advance } = contactStage(t);
  const tank = marchingSheep(s, 0.15, 1);
  tank.maxHp = 3;
  tank.hp = 3;
  tank.kind = 'tank';
  draw();
  advance('R');
  draw();
  assert.equal(tank.hp, 2);
  for (let i = 0; i < 7; i++) {
    advance();
    draw();
  }
  assert.equal(cast.blows.held(tank.uid), false);
  s.enemies.splice(s.enemies.indexOf(tank), 1);
  const remains = cast.take(tank.uid);
  assert.equal(remains?.blood, 0xc81e2e);
  advance();
  draw();
  assert.equal(cast.blows.busy(tank.uid), false);
});
void test('a portrait Rampage strike with Long Legs reaches the visible target before either hoof or attacker can pass the frame', (t) => {
  for (const side of [-1, 1] as const) {
    const { s, cast, pony, draw, advance } = contactStage(t);
    s.meter.until = 5;
    s.mods.reach = 1.25;
    const sheep = marchingSheep(s, STEP + (232 - 92) / 600, side);
    sheep.v = 600;
    draw(290);
    const at = cast.where(sheep.uid);
    if (!at) throw new Error('No actor');
    assert.ok(Math.abs(at.x) + at.h * 0.47 < 290);
    const hits = advance(side === 1 ? 'R' : 'L').filter(
      (e) => e.type === 'hit',
    );
    assert.equal(hits[0]?.uid, sheep.uid);
    assert.equal(Math.round(Math.abs(hits[0]?.x ?? 0)), 232);
    draw(290);
    const reach = shoeTip(pony, side);
    const spot = cast.blows.point(sheep.uid);
    if (!spot) throw new Error('No physical impact');
    assert.ok(side * reach.x > 182 && side * reach.x < 246);
    assert.ok(Math.hypot(reach.x - spot.x, reach.y - spot.y) < 0.01);
  }
});

void test('an early kick puts the trapped animal and shoe ahead of the next body on the bank, then settles behind it', (t) => {
  const { s, actors, pony, draw, advance } = contactStage(t);
  const back = marchingSheep(s, 1.14, 1);
  back.actor = 'pantsPig';
  const front = marchingSheep(s, STEP + 0.16, 1);
  draw(290);
  const crowd = actors.children.find((c) => c.label === back.actor);
  const victim = actors.children.find(
    (c) => c.label === front.actor && c.x > 0,
  );
  if (!crowd || !victim) throw new Error('Both actors must be on stage');
  assert.ok(crowd.zIndex > pony.view.zIndex);
  const events = advance('R');
  assert.equal(events.find((ev) => ev.type === 'hit')?.uid, front.uid);
  draw(290);
  for (let i = 0; i <= 6; i++) {
    if (i) {
      advance();
      draw(290);
    }
    assert.ok(crowd.zIndex < victim.zIndex);
    assert.ok(victim.zIndex < pony.view.zIndex);
  }
  for (let i = 0; i < 13; i++) advance();
  draw(290);
  assert.ok(crowd.zIndex > pony.view.zIndex);
});

void test('an egg, stamp or goose sticks through an excused tap and lands on the first victim inside six ticks', (t) => {
  for (const guest of ['panicEgg', 'stamp', 'goose'] as const) {
    const { pony, s, cast, advance, draw } = contactStage(t);
    marchingSheep(s, -0.32, -1).actor = guest;
    draw();
    const hurt = advance().find((ev) => ev.type === 'hurt');
    assert.ok(hurt && hurt.actor === guest);
    pony.hurt(s, hurt);
    draw();
    const stuck = pony.view.getChildByLabel('mouthful', true);
    const free = advance('L').find((ev) => ev.type === 'kick');
    draw();
    assert.equal(free?.grade, 'good');
    assert.equal(free?.d, 0);
    assert.equal(stuck?.visible, true);
    const sheep = marchingSheep(s, s.time + STEP, 1);
    draw();
    advance('R');
    for (let tick = 0; tick < 6; tick++) advance();
    draw();
    const spit = pony.view.getChildByLabel('spitball', true);
    const mark = cast.where(sheep.uid);
    const heel = cast.blows.point(sheep.uid);
    if (!spit || !mark || !heel) throw new Error('Lost contact');
    assert.equal(stuck?.visible, false);
    assert.equal(spit.visible, true);
    assert.ok(Math.abs(shoeTip(pony, 1).x - heel.x) < 1e-6);
    assert.ok(Math.abs(spit.x * pony.view.scale.x - mark.x) < 1e-6);
    pony.vanish(true);
    assert.equal(spit.visible, false);
  }
});

void test('a lethal sheep sends Buttercup away from its lane even when another sheep arrived first on the other side', (t) => {
  for (const side of [-1, 1] as const) {
    const { s, pony, draw, advance } = contactStage(t);
    s.enemies.length = 0;
    const bystander = marchingSheep(s, 110 * STEP, side === 1 ? -1 : 1);
    const killer = marchingSheep(s, STEP, side);
    s.pony.hearts = 1;
    s.pony.mendAt = 6;
    draw();
    let struck = false;
    for (let tick = 1; tick <= 45; tick++) {
      const blow = advance().find((e) => e.type === 'hurt');
      if (blow) {
        assert.equal(blow.uid, killer.uid);
        pony.hurt(s, blow);
        struck = true;
        break;
      }
      draw();
    }
    assert.equal(struck, true);
    assert.equal(s.phase, 'dead');
    assert.equal(
      s.enemies.find((actor) => actor.actor === s.killer)?.uid,
      bystander.uid,
    );
    assert.deepEqual(pony.deathKnock(), [-side * 260, -460]);
  }
});
