import assert from 'node:assert/strict';
import { before, test, type TestContext } from 'node:test';
import { bookRoadshow } from '../../../src/view/players/booking';
import { Litter } from '../../../src/view/arena/litter';
import type { FuryCue } from '../../../src/audio/cues';
import { placeEnemy } from '../../../src/sim/combat/paths';
import { realmArt, standardRoute } from '../../../src/sim/content/realms';
import { venueAt } from '../../../src/sim/content/venues';
import { createFury } from '../../../src/sim/sim';
import { STEP } from '../../../src/sim/tuning';
import type { FuryEvent } from '../../../src/sim/types/types';
import { ambience } from '../../../src/view/ambience';
import { CastView } from '../../../src/view/cast';
import type { TicketHolder } from '../../../src/view/players/fall';
import {
  sheetPath,
  stageParts,
  venuePainting,
} from '../../../src/view/players/program';
import { PonyView } from '../../../src/view/pony-view';
import type { Show } from '../../../src/view/show';
import { marchingSheep, playButtons } from '../../combat/entrants';
import { shoeTip } from '../../rigs/shoe-tip';
import { shaderCanvas } from '../../support/shader-canvas';
import { theatre, isPaintedSprite } from '../../support/theatre';
import { hangPainting, mountPainting } from '../workshop';

before(() => bookRoadshow());

type Kill = Extract<FuryEvent, { type: 'kill' }>;

async function lane(t: TestContext, tier: 0 | 3 = 3) {
  shaderCanvas(t);
  const art = theatre(t);
  const page = stageParts(18);
  if (!page) throw new Error('Missing flume page');
  await art.load(page);
  await art.load(sheetPath('kit-bubbles'));
  const actors = new Litter().view;
  const floor = new Litter().view;
  const sounds: FuryCue[] = [];
  const cast = new CastView(actors, floor, art, {
    play: (note) => sounds.push(note),
  });
  const pony = new PonyView(art);
  actors.addChild(pony.view);
  const s = createFury({ seed: 11 });
  s.phase = 'wave';
  s.stop = 17;
  const show = (span = 290) => {
    cast.update(s, s.time, STEP, span);
    pony.update(s, s.time, STEP, 1);
    cast.dive?.breathe(pony);
  };
  const submerge = () => cast.submerge({ get: () => tier });
  t.after(() => {
    cast.clear();
    actors.destroy({ children: true, context: true });
    floor.destroy({ children: true, context: true });
    pony.shadow.destroy({ context: true });
  });
  return { s, actors, cast, pony, sounds, show, submerge, art };
}

void test('the visible rising flume sounds once on a cold retry and once after a later trip finishes fading', async (t) => {
  const { art, s, cast, sounds, show, submerge } = await lane(t);
  s.route = standardRoute();
  await art.load(realmArt('reef'));
  const expected: string[] = [];
  for (const [stop, fade] of [
    [17, 0],
    [41, 0.6],
  ] as const) {
    const venue = venueAt(s.route, stop);
    s.stop = stop;
    s.phase = fade ? 'wave' : 'intro';
    await art.load(venuePainting(venue));
    const painting = await mountPainting(art, venue, fade);
    const fit = hangPainting(t, painting);
    submerge();
    const stage = { scenery: { live: painting } };
    const arena = { sign: { report() {} }, omens: { mark() {} } };
    const field = { stage, arena, cast, bodies: -1 } as unknown as Show;
    const pose = (at: number) => {
      s.time = stop * 30 + at;
      painting.place(0, at, 3);
      ambience(field, s);
      show();
    };
    pose(0);
    pose(fade + 0.58);
    assert.deepEqual(sounds, expected);
    pose(fade + 0.61);
    expected.push('flume-dive');
    assert.deepEqual(sounds, expected);
    fit(568, 320);
    pose(fade + 0.61);
    if (fade) {
      const rocket = (after: number) => {
        const at = fade + 0.61 + after;
        const e = marchingSheep(s, stop * 30 + at + 0.14, 1);
        pose(at);
        const remains = cast.take(e.uid, true);
        if (!remains) throw new Error('No swimmer');
        const kill: Kill = {
          type: 'kill',
          ...e,
          cause: 'drive',
          grade: 'perfect',
          chain: 2,
          points: 100,
        };
        s.enemies.length = 0;
        const jet = cast.dive?.eject(kill, remains, 'fling');
        assert.equal(jet?.sprite.parent?.label, 'bubble rocket');
      };
      rocket(1.18);
      assert.deepEqual(sounds, expected);
      rocket(1.58);
      expected.push('flume-breach');
    }
    pose(fade + 2.8);
    assert.deepEqual(sounds, expected);
    cast.clear();
  }
});

void test('the nearest swimmers paddle in opposite directions and put their feet back at maximum assisted reach', async (t) => {
  const { s, actors, cast, show, submerge } = await lane(t);
  const left = marchingSheep(s, 1.2, -1);
  const right = marchingSheep(s, 1.2, 1);
  const ticket = JSON.stringify(s.enemies);
  show();
  const dry = cast.where(left.uid);
  if (!dry) throw new Error('Missing left');
  submerge();
  show();
  const wet = cast.where(left.uid);
  if (!wet) throw new Error('Missing swimmer');
  assert.equal(wet.x, dry.x);
  assert.ok(wet.y < dry.y - 16);
  const rigs = actors
    .getChildrenByLabel('duck paddle', true)
    .filter((m) => m.visible);
  assert.deepEqual(
    rigs.map((r) => Math.sign(r.scale.x)).sort((a, b) => a - b),
    [-1, 1],
  );
  const hands = rigs.map((r) => r.getChildByLabel('arm'));
  const turns = hands.map((h) => h?.rotation);
  assert.equal(JSON.stringify(s.enemies), ticket);
  s.time = 0.218;
  for (const e of [left, right]) placeEnemy(e, s.time);
  show();
  for (const [i, hand] of hands.entries())
    assert.ok(Math.abs((hand?.rotation ?? 0) - (turns[i] ?? 0)) > 0.52);
  s.time = 0.74;
  for (const e of [left, right]) placeEnemy(e, s.time);
  show();
  assert.equal(rigs.filter((r) => r.visible).length, 0);
  const landed = cast.where(left.uid);
  cast.clear();
  show();
  assert.deepEqual(cast.where(left.uid), landed);
});

void test('banks, live projectiles, linked pairs and mounted fighters follow the original approach through the water', async (t) => {
  const { s, actors, cast, show, submerge } = await lane(t);
  const bank = marchingSheep(s, 1.1, -1);
  bank.actor = 'piggy';
  bank.kind = 'pinata';
  const shot = marchingSheep(s, 1.23, 1);
  shot.actor = 'bouquet';
  shot.kind = 'shot';
  const linked = marchingSheep(s, 1.1, 1);
  linked.link = 9;
  const rider = marchingSheep(s, 1.15, -1);
  rider.riders = 3;
  const positions = () => s.enemies.map((e) => cast.where(e.uid));
  show();
  const dry = positions();
  submerge();
  show();
  assert.deepEqual(positions(), dry);
  assert.equal(
    actors.getChildrenByLabel('duck paddle', true).some((d) => d.visible),
    false,
  );
});

void test('a real early kick keeps all six contact ticks on the shoe and rockets that exact actor into the front row', async (t) => {
  const { s, actors, cast, pony, show, submerge, sounds } = await lane(t);
  const sheep = marchingSheep(s, STEP + 0.16, 1);
  submerge();
  show();
  const rig = actors.getChildByLabel('sheep');
  if (!rig) throw new Error('Missing fleece');
  const returned: TicketHolder[] = [];
  const release = (ev: Kill) => {
    const actor = cast.take(ev.uid, true);
    if (!actor) throw new Error('Lost victim');
    const body = cast.dive?.eject(ev, actor, 'fling');
    if (!body) throw new Error('Missed water launch');
    body.catch = (b) => returned.push(b);
  };
  const events = playButtons(s, 'R');
  const dead = events.find((e) => e.type === 'kill');
  if (!dead) throw new Error('Missed hoof');
  assert.equal(dead.grade, 'good');
  for (const ev of events) {
    if (ev.type === 'kick') {
      pony.kick(s, ev);
      cast.blows.expect(ev);
    }
    if (ev.type === 'hit') cast.contact(pony, s, ev);
  }
  cast.blows.after(dead.uid, () => release(dead));
  for (let k = 0; k <= 6; k++) {
    if (k) playButtons(s);
    show();
    const p = cast.blows.point(sheep.uid);
    if (!p) throw new Error('Released before six ticks');
    const shoe = shoeTip(pony, 1);
    assert.ok(Math.hypot(shoe.x - p.x, shoe.y - p.y) < 0.01);
    assert.equal(rig.parent, actors);
  }
  const pose = [rig.x, rig.y, rig.rotation];
  playButtons(s);
  show();
  assert.deepEqual([rig.x, rig.y, rig.rotation], pose);
  assert.equal(rig.parent?.label, 'bubble rocket');
  assert.deepEqual(sounds, ['flume-breach']);
  s.time += 0.43;
  show();
  assert.ok(rig.y < (pose[1] ?? 0) - 215);
  assert.ok(rig.x > 0);
  const risen = [rig.x, rig.y, rig.rotation];
  show(570);
  assert.deepEqual([rig.x, rig.y, rig.rotation], risen);
  const spray = actors
    .getChildrenByLabel('jet bubble', true)
    .filter((b) => b.visible);
  assert.ok(spray.length >= 3 && spray.length <= 6);
  assert.ok(spray.every((b) => b.y > rig.y));
  s.time += 1.4;
  show();
  show();
  assert.equal(returned.length, 1);
  assert.equal(returned[0]?.sprite, rig);
  assert.equal(rig.parent, null);
  rig.destroy({ children: true });
});

void test('rapid impacts leave bounded ascending plumes on a low tier without relaunching any paid drive, boss or bank', async (t) => {
  const { s, actors, cast, submerge, show, pony } = await lane(t);
  submerge();
  const victim = marchingSheep(s, STEP + 0.16, 1);
  show();
  const dive = cast.dive;
  if (!dive) throw new Error('Dry stage');
  const knock: Kill = {
    type: 'kill',
    ...victim,
    grade: 'perfect',
    cause: 'kick',
    chain: 1,
    points: 100,
  };
  const body = cast.take(victim.uid, true);
  if (!body) throw new Error('No launch');
  assert.equal(dive.eject(knock, body, 'drive'), null);
  for (const kind of ['shot', 'boss', 'pinata', 'vip'] as const)
    assert.equal(
      dive.eject({ ...knock, kind, cause: 'drive' }, body, 'fling'),
      null,
    );
  const flight = dive.eject({ ...knock, cause: 'drive' }, body, 'fling');
  assert.equal(flight?.sprite, body.player?.view);
  for (let k = 0; k < 140; k++) {
    const side = k % 2 === 0 ? 1 : -1;
    dive.hit({ type: 'clang', side, uid: k }, { x: side * 130, y: -48 }, 0);
  }
  s.time = 0.36;
  show();
  const foam = actors
    .getChildrenByLabel('breach bubble', true)
    .filter((b) => b.visible);
  assert.ok(foam.length >= 6 && foam.length <= 12);
  assert.ok(
    foam.every(
      (b) => isPaintedSprite(b) && b.texture.width === 19 && b.y < -48,
    ),
  );
  assert.ok(foam.some((b) => b.x < -90) && foam.some((b) => b.x > 90));
  const breath = actors
    .getChildrenByLabel('nose bubble', true)
    .find((b) => b.visible);
  if (!breath) throw new Error('Missing breath');
  const origin = breath.x;
  pony.view.scale.x *= -1;
  dive.breathe(pony);
  assert.equal(breath.x, origin);
  cast.clear();
  assert.equal(flight?.sprite.destroyed, true);
  assert.equal(actors.getChildrenByLabel('bubble rocket', true).length, 0);
});

void test('a drive striking a swimmer away from the hoof keeps the same ring through the hitch, then spins it around the feet', async (t) => {
  const { s, cast, actors, submerge, show, pony } = await lane(t, 0);
  const wreck = marchingSheep(s, 1.3, 1);
  submerge();
  show();
  const paddle = actors
    .getChildrenByLabel('duck paddle', true)
    .find((p) => p.visible);
  if (!paddle) throw new Error('Missing paddle');
  const foam = paddle.getChildByLabel('ring', true);
  if (!foam) throw new Error('Lost ring');
  const dead: Kill = {
    type: 'kill',
    ...wreck,
    grade: 'perfect',
    cause: 'drive',
    chain: 2,
    points: 100,
  };
  s.enemies.length = 0;
  cast.contact(pony, s, { ...wreck, type: 'bowled', source: 403, chain: 2 });
  cast.blows.after(wreck.uid, () => {
    const actor = cast.take(wreck.uid, true);
    if (!actor) throw new Error('Victim lost');
    cast.dive?.eject(dead, actor, 'fling');
  });
  s.time = 0.103;
  show();
  assert.equal(paddle.visible, true);
  s.time += 0.049;
  show();
  const from = foam.getGlobalTransform();
  s.time += 0.009;
  show();
  assert.equal(paddle.visible, false);
  const duck = actors
    .getChildrenByLabel('rescue duck', true)
    .find((p) => p.visible);
  const ring = duck?.getChildByLabel('ring')?.getGlobalTransform();
  assert.equal(duck?.getChildByLabel('ring'), foam);
  if (!ring) throw new Error('Missing rescue tube');
  assert.ok(Math.hypot(from.tx - ring.tx, from.ty - ring.ty) < 1);
  s.time += 0.45;
  show();
  assert.ok((duck?.y ?? 0) < -360);
});
