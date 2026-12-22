import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { hasAct } from '../../src/sim/content/bosses';
import { kickable } from '../../src/sim/combat/kick';
import { tapFury } from '../../src/sim/sim';
import { STEP } from '../../src/sim/tuning';
import type { FuryArt } from '../../src/view/art';
import { headlinerRoom } from '../../src/view/headliners/dais';
import { Headliner } from '../../src/view/headliners/headliner';
import { CastingOffice } from '../../src/view/openers/bout/company';
import {
  actorPath,
  costumePath,
  headlinerPath,
} from '../../src/view/players/program';
import { chargedWave, marchingSheep, playButtons } from '../combat/entrants';
import { bossBout } from '../combat/late-cast';
import { standsLayout } from '../controls/stand-fixture';
import { findPerformer } from '../headliners/rehearsal';
import { stepOnce } from '../support/fury-bot';
import { isPaintedSprite, theatre } from '../support/theatre';

async function castOff(cast: CastingOffice, art: FuryArt) {
  const round = chargedWave();
  const first = marchingSheep(round, STEP, -1);
  const second = marchingSheep(round, STEP, 1);
  second.actor = 'tomato';
  await art.load(actorPath(first.actor));
  await art.load(actorPath(second.actor));
  const two = [first, second].map((e) => cast.cast(art, round, e));
  const events = playButtons(round, 'L', 'R');
  assert.equal(events.filter((e) => e.type === 'kill').length, 2);
  return two.map((member) => {
    const { texture } = cast.take(member, art, false, false);
    member.sprite.destroy({ children: true });
    member.shadow.destroy();
    assert.ok(texture.width > 1);
    return texture.uid;
  });
}

async function hire(t: TestContext, stop: number, dress: boolean, seed = 11) {
  const art = theatre(t);
  await art.load(costumePath('bonebroth'));
  const cast = new CastingOffice();
  const portraits = dress
    ? await castOff(cast, art)
    : [0, 4].map((i) => art.cutout('bonebroth', i).uid);
  const { s, host } = bossBout(stop, seed);
  const b = host.bout;
  if (b?.kind !== 'suit') assert.fail('Missing hired limbs');
  if (!hasAct(host.actor)) assert.fail('Missing suit costume');
  await art.load(headlinerPath(host.actor));
  const mounted = cast.cast(art, s, host);
  const body = mounted.player;
  if (!(body instanceof Headliner)) assert.fail('Missing principal');
  t.after(() => {
    body.dispose();
    mounted.shadow.destroy();
    cast.shade.destroy();
  });
  const find = (name: string) => findPerformer(body.view, name);
  const layer = find('secondhand suit');
  function draw(width = 320, height = 568) {
    const layout = standsLayout(width, height);
    mounted.place(s, host, s.time, layout.span, false, headlinerRoom(layout));
    return layout;
  }
  const through = (ready: () => boolean) => {
    const end = s.step + 660;
    while (!ready() && s.step < end) {
      stepOnce(s);
      if (s.step % 10 === 0) draw();
    }
    assert.ok(ready(), 'missed a sleeve at tick ' + s.step);
    draw();
  };
  function paid() {
    tapFury(s, host.side);
    const events = stepOnce(s);
    assert.ok(events.some((e) => e.type === 'hit' && e.uid === host.uid));
  }
  const meet = () => {
    through(() => kickable(s, host, host.side));
    return { x: body.contact.x, y: body.contact.y };
  };
  return {
    b,
    s,
    host,
    layer,
    body,
    draw,
    find,
    through,
    meet,
    paid,
    portraits,
  };
}

void test('two actual fallen cast members become a high and low blow, then just the second leaves on stolen legs', async (t) => {
  const {
    layer,
    draw,
    b,
    s,
    host,
    body,
    find,
    through,
    meet,
    paid,
    portraits,
  } = await hire(t, 20, true);
  draw();
  assert.equal(layer.visible, false);
  const borrowed = layer.getChildrenByLabel('borrowed face', true);
  const faces = borrowed.map((prop) => {
    assert.ok(isPaintedSprite(prop));
    return prop.texture.uid;
  });
  assert.deepEqual(faces, portraits);
  assert.notEqual(faces[0], faces[1]);
  const fist = find('left sleeve');
  const boot = find('right sleeve');
  const legs = find('walkout');
  const high = meet();
  assert.equal(high.y, -68);
  assert.ok(Math.abs(high.x - (host.d - 250) * host.side) < 0.01);
  assert.ok(Math.abs(fist.x + 34 - Math.abs(high.x)) < 0.01);
  paid();
  assert.equal(b.left, false);
  assert.equal(b.right, true);
  through(() => s.time >= b.hit + 0.25);
  assert.ok(fist.x < boot.x + 60);
  assert.ok(legs.visible && legs.x < 30);
  assert.equal(legs.y, -46);
  const low = meet();
  assert.equal(fist.visible, false);
  assert.equal(low.y, -38);
  assert.ok(Math.abs(boot.x + 34 - Math.abs(low.x)) < 0.01);
  const toe = find('right shoe');
  const anchored = toe.rotation;
  paid();
  assert.equal(b.move, 'bare');
  through(() => s.time >= b.hit + 0.17);
  assert.ok(legs.visible && legs.scale.y > 0.5);
  assert.ok(Math.abs(toe.rotation - anchored) > 0.1);
  const launch = legs.y;
  through(() => s.time >= b.hit + 0.19);
  assert.ok(legs.visible && Math.abs(legs.y - launch) < 2);
  through(() => s.time >= b.hit + 0.41);
  const near = find('right shoe');
  const far = find('left shoe');
  assert.equal(near, toe);
  assert.equal(near.rotation, -far.rotation);
  assert.equal(legs.visible, true);
  assert.ok(Math.abs(boot.x - legs.x) < 8);
  assert.ok(Math.abs(boot.y + 14 - legs.y) < 0.01);
  const foot = near.rotation;
  through(() => s.time >= b.hit + 0.54);
  assert.ok(Math.abs(near.rotation - foot) > 0.5);
  assert.equal(boot.visible, true);
  body.finish(s.time, 0.24);
  assert.equal(layer.visible, false);
});

void test('an empty stockroom supplies two skeletal parts and a missed hook hurts without shedding either one', async (t) => {
  const { b, s, host, find, through, meet, portraits, draw } = await hire(
    t,
    29,
    false,
  );
  const high = meet();
  const active = find('left sleeve');
  const standIn = findPerformer(active, 'borrowed face');
  assert.ok(isPaintedSprite(standIn));
  assert.equal(standIn.texture.uid, portraits[0]);
  assert.equal(high.y, -68);
  through(() => s.tally.hurts > 0);
  assert.ok(host.shove && host.shove.from < 90);
  assert.equal(b.left && b.right, true);
  assert.equal(find('walkout').y, -46);
  assert.equal(find('last bone').visible, false);
  draw();
  assert.equal(active.visible, true);
  const second = meet();
  assert.equal(second.y, -38);
  const other = findPerformer(find('right sleeve'), 'borrowed face');
  assert.ok(isPaintedSprite(other));
  assert.equal(other.texture.uid, portraits[1]);
  const spare = find('spare skull');
  assert.ok(isPaintedSprite(spare));
  assert.equal(spare.texture.uid, portraits[0]);
  assert.equal(spare.parent, other.parent);
});

function stripSuit(ring: Awaited<ReturnType<typeof hire>>, key: 'L' | 'R') {
  const { host, through, draw, s } = ring;
  through(() => host.count === (key === 'L' ? 1 : 2));
  const strike = Math.round(host.at / STEP) - 4;
  const from = strike - (key === 'L' ? 46 : 38) - 45;
  const hp = host.hp;
  const keys = [key, key, 'P', 'S'] as const;
  while (s.step < strike - 1) {
    const press = keys[(s.step + 1 - from) / 15];
    if (press) playButtons(s, press);
    else stepOnce(s);
    if (s.step % 10 === 0) draw();
  }
  const events = stepOnce(s);
  const code = key === 'L' ? 'LLRR.LL' : 'LLRR.RR';
  assert.ok(
    events.some(
      (ev) =>
        ev.type === 'hit' &&
        ev.uid === host.uid &&
        ev.footwork?.code === code &&
        ev.footwork.strike === 0,
    ),
  );
  assert.equal(host.hp, hp - 1);
  return strike;
}

void test('one two-part POWER break survives a skipped paint and gives only the striking mouth a getaway', async (t) => {
  const ring = await hire(t, 20, true, 2);
  const { s, b, find, draw, through, layer } = ring;
  const strike = stripSuit(ring, 'L');
  assert.deepEqual([b.left, b.right, b.move], [false, false, 'bare']);
  for (let i = 0; i < 9; i++) stepOnce(s);
  draw();
  const head = find('left sleeve');
  const scrap = find('right sleeve');
  assert.deepEqual([head.visible, scrap.visible], [true, true]);
  through(() => s.step === strike + 24);
  assert.ok(head.x - scrap.x > 70);
  assert.equal(layer.getChildrenByLabel('walkout', true).length, 1);
  assert.equal(find('walkout').visible, true);
  through(() => s.step === strike + 90);
  assert.equal(scrap.visible, false);
  assert.equal(head.visible, true);
  through(() => s.step === strike + 150);
  assert.equal(head.visible, false);
  assert.equal(find('walkout').visible, false);
  assert.equal(b.move, 'bare');
  assert.equal(find('last bone').visible, true);
});

void test('both mirrored return visits lead with a knee in the painted cuff before the high hook', async (t) => {
  for (const stop of [44, 53]) {
    const { host, body, draw, meet, find, paid } = await hire(t, stop, false);
    assert.equal(host.side, stop === 44 ? 1 : -1);
    const kick = meet();
    assert.equal(kick.y, -38);
    const knee = find('right sleeve');
    for (const [w, h] of [
      [320, 568],
      [568, 320],
      [854, 248],
      [1280, 800],
    ] as const) {
      const layout = draw(w, h);
      const tip = body.view.toLocal({ x: 34, y: 0 }, knee);
      assert.ok(Math.hypot(tip.x - kick.x, tip.y - kick.y) < 0.01);
      const corner = knee.toGlobal({ x: 34, y: 0 });
      assert.ok(corner.x * host.side > 65 && Math.abs(corner.x) < layout.span);
      assert.ok(knee.getBounds().height * layout.zoom > 20);
    }
    paid();
    assert.equal(meet().y, -68);
  }
});

void test('two different POWER hits on the Widow’s second visit leave one bare jab and never restart the escape', async (t) => {
  const ring = await hire(t, 44, true, 1);
  const { s, host, find, through } = ring;
  const hp = host.hp;
  const first = stripSuit(ring, 'L');
  through(() => s.step === first + 33);
  const legs = find('walkout');
  const stolen = find('right sleeve');
  assert.equal(legs.visible, true);
  assert.ok(Math.abs(legs.x - stolen.x) < 8);
  const second = stripSuit(ring, 'R');
  through(() => s.step === second + 34);
  assert.equal(host.hp, hp - 2);
  assert.equal(legs.visible, false);
  assert.equal(stolen.visible, false);
  assert.equal(find('left sleeve').visible, false);
  assert.equal(find('last bone').visible, true);
});

function defend(s: Awaited<ReturnType<typeof hire>>['s']) {
  for (const enemy of s.enemies)
    if (kickable(s, enemy, enemy.side)) tapFury(s, enemy.side);
  stepOnce(s);
}

function getaway(ring: Awaited<ReturnType<typeof hire>>) {
  const { s, b, find, meet, draw, paid } = ring;
  function skip(gap: number) {
    for (let tick = 0; tick < gap; tick++) stepOnce(s);
    draw();
  }
  meet();
  const left = find('left sleeve'),
    right = find('right sleeve');
  const cuff = b.move === 'left' ? left : right;
  const runner = cuff === left ? right : left;
  const face = findPerformer(cuff, 'borrowed face');
  const zoom = draw().zoom;
  assert.ok(face.getBounds().width * zoom > 34);
  const coat = find('dinner jacket');
  assert.ok(coat.getBounds().width * zoom > 40);
  const start = cuff.toGlobal({ x: 0, y: 0 });
  paid();
  for (const gap of [32, 8, 8]) {
    skip(gap);
    const at = cuff.toGlobal({ x: 0, y: 0 });
    assert.ok((start.y - at.y) * zoom > 53);
    assert.ok(Math.abs(at.x) * zoom < 146);
    assert.equal(cuff.visible, true);
    assert.equal(coat.visible, true);
    assert.notEqual(b.left, b.right);
    const short = draw(854, 248);
    assert.ok(short.ground + short.zoom * cuff.getBounds().y > 4);
  }
  meet();
  paid();
  const last = s.step;
  const head = findPerformer(runner, 'borrowed face');
  const hip = find('walkout');
  for (const gap of [48, 8, 8, 8]) {
    skip(gap);
    const collar = coat.toGlobal({ x: 0, y: 0 });
    const crown = head.toGlobal({ x: 0, y: 0 });
    const legs = hip.toGlobal({ x: 0, y: 0 });
    assert.equal(coat.visible, true);
    assert.ok((legs.y - crown.y) * zoom > 29);
    assert.ok(Math.abs(collar.x - legs.x) * zoom < 7);
    assert.ok(Math.abs(crown.x - legs.x) * zoom < 7);
    assert.ok(legs.y > collar.y);
    assert.ok(collar.y > crown.y);
    assert.ok(Math.abs(collar.x) * zoom > 51);
  }
  for (let tick = 72; tick < 150; tick++) defend(s);
  draw();
  assert.equal(s.step, last + 150);
  assert.equal(coat.visible, false);
}

void test('both hired coats lose a flying cuff before the other mouth gets the jacket and shoes at phone cadence', async (t) => {
  for (const stop of [20, 29, 44, 53]) {
    const ring = await hire(t, stop, true);
    getaway(ring);
    assert.equal(ring.b.move, 'bare');
  }
});
