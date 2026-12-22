import assert from 'node:assert/strict';
import test from 'node:test';
import { PERCH, wound } from '../../src/sim/combat/blast';
import { placeEnemy } from '../../src/sim/combat/paths';
import { stepScripts } from '../../src/sim/combat/scripts';
import { bossAct, type BossActor } from '../../src/sim/content/bosses';
import { bossAt, plusOneAt, standardRoute } from '../../src/sim/content/realms';
import { applyFury } from '../../src/sim/def';
import { createFury } from '../../src/sim/sim';
import { STEP, STRIKE } from '../../src/sim/tuning';
import type { Side } from '../../src/sim/types/types';
import { FuryArt } from '../../src/view/art';
import { headlinerRoom } from '../../src/view/headliners/dais';
import { CastMember } from '../../src/view/players/member';
import { fitLayout } from '../../src/view/stage';
import { marchingSheep } from '../combat/entrants';
import { bossBout, bossLaunch, loadBarrel } from '../combat/late-cast';
import { knockoutScreen } from '../interval/knockout';
import { perfectBot, stepOnce } from '../support/fury-bot';
import { findPerformer, sparringRing } from './rehearsal';
import { shaderCanvas } from '../support/shader-canvas';

function defend({ s }: ReturnType<typeof bossBout>) {
  perfectBot(s, (button) => applyFury(s, button));
  stepOnce(s);
}

function vault(bout: ReturnType<typeof bossBout>, hurry = false) {
  const { s } = bout;
  while (s.step < 2400 && s.phase === 'boss') {
    defend(bout);
    const boss = s.enemies.find((enemy) => enemy.kind === 'boss');
    if (!boss) break;
    const arc = boss.path;
    if (arc.type !== 'arc' || arc.from * arc.to >= 0) continue;
    if (hurry && arc.span >= 2 * s.grid.beat) continue;
    return { s, arc, uid: boss.uid };
  }
  assert.fail('No perch swap at stop ' + s.stop);
}

void test('the surviving Blue Bastard crosses centre in one continuous stride in both directions and on a hurried hop', (t) => {
  for (const [stop, hurry] of [
    [119, false],
    [95, false],
    [95, true],
  ] as const) {
    const { s, arc, uid } = vault(bossBout(stop), hurry);
    const { cast } = sparringRing(t, 290);
    for (const span of [290, 417]) {
      const perch = span === 290 ? 208.92 : PERCH;
      for (let i = 0; i <= 60; i++) {
        const time = arc.at + (arc.span * i) / 60;
        cast.update(s, time, 0, span);
        const x = cast.headliner(uid)?.x;
        if (x === undefined) assert.fail('Lost survivor');
        const expected = Math.sign(arc.from) * perch * (1 - i / 30);
        assert.ok(Math.abs(x - expected) < 0.001, 'sample ' + i + ' at ' + x);
      }
    }
  }
});

void test('turning a short phone under a vault keeps the solar face below the score rail and restores the full landing size', (t) => {
  const { s, arc, uid } = vault(bossBout(119));
  const { cast } = sparringRing(t, 417);
  const short = fitLayout(knockoutScreen(568, 320));
  const tall = fitLayout(knockoutScreen(320, 568));
  const middle = arc.at + arc.span / 2;
  for (const view of [short, tall, short]) {
    const rail = view.board.bout.statusY + 24 * view.ui;
    const room = headlinerRoom(view);
    cast.update(s, middle, 0, view.span, room);
    const body = cast.headliner(uid);
    if (!body) assert.fail('Lost Blue Bastard');
    const face = findPerformer(body, 'solar-disc');
    const centre = face.toGlobal({ x: 0, y: 0 });
    const y = view.ground + centre.y * view.zoom;
    assert.ok(y > rail, 'solar centre at ' + y);
    assert.ok(face.getBounds().width * view.zoom > 140);
    if (view === tall) assert.equal(body.scale.y, 0.74);
    cast.update(s, arc.at + arc.span, 0, view.span, room);
    assert.equal(body.scale.y, view === short ? 1 : 0.74);
    assert.ok(Math.abs(body.y - body.pivot.y * body.scale.y) < 0.001);
  }
});

void test('the last plate stays on its owner during a hurried crossing and returns to its original perch fit', (t) => {
  const bout = bossBout(119);
  const { s, host } = bout;
  while (s.step < 404) defend(bout);
  assert.equal(host.path.type, 'hold');
  wound(s, host, host.hp, 'gadget', 'good');
  assert.equal(host.hard, true);
  const { arc } = vault(bout, true);
  const { cast, lane } = sparringRing(t, 417);
  for (const screen of [knockoutScreen(568, 320), knockoutScreen(320, 568)]) {
    const view = fitLayout(screen);
    const room = headlinerRoom(view);
    cast.update(s, arc.at, 0, view.span, room);
    const body = cast.headliner(host.uid);
    if (!body) assert.fail('No plated headliner');
    const plate = findPerformer(lane, 'tin helmet');
    const fit = body.scale.y;
    const rim = plate.scale.y;
    const rise = body.y - plate.y;
    assert.ok(Math.abs(rise - 420 * 0.36) < 0.01);
    for (const p of [0.25, 0.5, 0.75, 1]) {
      cast.update(s, arc.at + p * arc.span, 0, view.span, room);
      const depth = body.scale.y / fit;
      assert.equal(plate.x, body.x);
      assert.ok(Math.abs(plate.scale.y - rim * depth) < 0.001);
      assert.ok(Math.abs(body.y - plate.y - rise * depth) < 0.001);
    }
  }
});

void test('Popcorn clears the score row on the first solo crossing after Frostbite falls', (t) => {
  const bout = bossBout(39);
  const { s, host } = bout;
  while (s.step < 240) defend(bout);
  assert.equal(host.actor, 'frostbite');
  assert.equal(wound(s, host, host.hp, 'kick', 'good'), true);
  const { arc, uid } = vault(bout);
  const { cast } = sparringRing(t, 417);
  for (const screen of [
    knockoutScreen(568, 320),
    knockoutScreen(430, 235),
    knockoutScreen(320, 480),
    knockoutScreen(1280, 720),
  ]) {
    const view = fitLayout(screen);
    const room = headlinerRoom(view);
    const time = arc.at + arc.span / 2;
    cast.update(s, time, 0, view.span, room);
    const body = cast.headliner(uid);
    if (!body) assert.fail('Missing guest');
    assert.equal(body.label, 'popcorn');
    const brim = findPerformer(body, 'brim').toGlobal({ x: 0, y: 0 });
    const y = view.ground + brim.y * view.zoom;
    assert.ok(y > view.board.bout.statusY + 24 * view.ui, 'brim at ' + y);
    assert.ok(Math.abs(body.x) < 0.001);
  }
});

void test('the Mothership pilot banks under the far gauge before the first landing on a short phone', (t) => {
  const { s, arc, uid } = vault(bossBout(4));
  const view = fitLayout(knockoutScreen(568, 320));
  const { cast } = sparringRing(t, view.span);
  const rail = view.board.bout;
  const start = rail.right - rail.flank;
  const bottom = rail.statusY + 24 * view.ui;
  let beneath = 0;
  for (let i = 0; i <= 60; i++) {
    const time = arc.at + (i / 60) * arc.span;
    cast.update(s, time, 0, view.span, headlinerRoom(view));
    const body = cast.headliner(uid);
    if (!body) assert.fail('Missing saucer');
    const pilot = findPerformer(body, 'pilot').toGlobal({ x: 0, y: 0 });
    if (view.cx + pilot.x * view.zoom < start) continue;
    const y = view.ground + pilot.y * view.zoom;
    assert.ok(y > bottom, 'pilot at ' + y + ' against rail ' + bottom);
    beneath++;
  }
  assert.ok(beneath >= 10);
});

function roster() {
  const route = standardRoute();
  const actors = new Set<BossActor>();
  for (let stop = 0; stop < 36; stop++) {
    actors.add(bossAt(route, stop).actor);
    const guest = plusOneAt(route, stop);
    if (guest) actors.add(guest.actor);
  }
  return actors;
}

function shotAt(art: FuryArt, actor: BossActor, side: Side, span: number) {
  const s = createFury({ seed: 11 });
  s.phase = 'boss';
  const e = marchingSheep(s, 1, side);
  e.kind = 'boss';
  e.actor = actor;
  e.ammo = bossAct(actor).second ? 2 : 1;
  e.born = -3;
  e.path = { type: 'hold', d: PERCH };
  e.next = 1;
  s.time = 1;
  placeEnemy(e, 1);
  const member = new CastMember(art, s, e, false);
  member.place(s, e, 1, span);
  const body = member.sprite;
  const prop = body.getChildByLabel('loaded');
  if (!prop?.visible) throw new Error('Missing ammunition on ' + actor);
  const x = body.x + prop.x * body.scale.x;
  const y = body.y + (prop.y - body.pivot.y) * body.scale.y;
  const scale = Math.abs(body.scale.x * prop.scale.x);
  stepScripts(s);
  const shot = s.enemies.find((a) => a.owner === e.uid);
  if (!shot) throw new Error('No shot from ' + actor);
  const round = new CastMember(art, s, shot, false);
  round.place(s, shot, s.time, span);
  const start = {
    ahead: round.sprite.zIndex > body.zIndex,
    x: round.x,
    y: round.y,
    scale: Math.abs(round.sprite.scale.x),
  };
  round.place(s, shot, shot.at, span);
  const landing = round.x * side;
  const perch = body.x * side;
  for (const ticket of [round, member]) {
    ticket.shadow.destroy({ context: true });
    ticket.sprite.destroy();
  }
  return { start, x, y, scale, landing, perch };
}

void test('both sides of a narrow phone fit at least eighty units behind each headliner while preserving a seamless release and landing', (t) => {
  shaderCanvas(t);
  const art = new FuryArt();
  t.after(() => art.dispose());
  const actors = roster();
  assert.equal(actors.size, 37);
  for (const actor of actors) {
    for (const side of [-1, 1] as const) {
      for (const span of [290, 580]) {
        const { start, x, y, scale, landing, perch } = shotAt(
          art,
          actor,
          side,
          span,
        );
        const label = actor + ' at ' + span;
        assert.equal(start.ahead, true, label + ' fired behind its thrower');
        assert.ok(span - perch >= 80, label + ' perched at ' + perch);
        assert.ok(
          Math.hypot(start.x - x, start.y - y) < 0.001,
          label +
            ' round jumped from ' +
            x +
            ',' +
            y +
            ' to ' +
            start.x +
            ',' +
            start.y,
        );
        assert.ok(
          Math.abs(start.scale - scale) < 0.001,
          label + ' grew from ' + scale + ' to ' + start.scale,
        );
        assert.ok(
          Math.abs(landing - STRIKE) < 0.001,
          label + ' missed the beat at ' + landing,
        );
      }
    }
  }
});

void test('a fast second throw travels less than half a round per 30 Hz frame and meets its live shot on time', (t) => {
  for (const [stop, span, firstTick, lastTick] of [
    [69, 290, 172, 207],
    [45, 418, 177, 213],
    [50, 290, 176, 212],
    [59, 418, 172, 207],
  ] as const) {
    const { cast } = sparringRing(t, span);
    const { s, host } = bossBout(stop, 11);
    if (stop !== 50) loadBarrel(host);
    else assert.equal(host.actor, 'claw');
    cast.update(s, s.time, STEP, span);
    const held = cast.headliner(host.uid)?.getChildByLabel('loaded');
    if (!held) assert.fail('Missing barrel on ' + host.actor);
    const first = bossLaunch(s, host);
    assert.equal(s.step, firstTick);
    cast.fire(s, host.uid, first.uid);
    const path: { x: number; y: number }[] = [];
    while (s.step < lastTick) {
      cast.update(s, s.time, STEP, span);
      if (held.visible) path.push(held.toGlobal({ x: 0, y: 0 }));
      stepOnce(s);
    }
    const second = s.enemies.find(
      (e) => e.owner === host.uid && e.uid !== first.uid,
    );
    if (!second) assert.fail('Missing second shot from ' + host.actor);
    assert.equal(second.born, lastTick * STEP);
    const radius = held.getBounds().height / 2;
    cast.fire(s, host.uid, second.uid);
    cast.enter(s, second.uid, span);
    const live = cast.where(second.uid);
    const last = path.at(-1);
    if (!live || !last) assert.fail('Missing release on ' + host.actor);
    assert.equal(held.visible, false);
    assert.ok(Math.hypot(live.x - last.x, live.y - last.y) < 0.001);
    // Every sampling phase can catch a different four-tick slice of the throw.
    assert.ok(path.length >= 12);
    for (const [i, point] of path.entries()) {
      const next = path[i + 4];
      if (!next) break;
      const jump = Math.hypot(next.x - point.x, next.y - point.y);
      assert.ok(jump < radius, host.actor + ' moved ' + jump + ' in one frame');
    }
  }
});

void test('Brenda releases a staged second egg in front of her hand while the first keeps the live lane', (t) => {
  const span = 290;
  const { cast, pony, lane } = sparringRing(t, span);
  const { s, host } = bossBout(35);
  loadBarrel(host);
  const shot = bossLaunch(s, host);
  cast.update(s, s.time, STEP, span);
  const first = lane.getChildByLabel('dawnEgg');
  const mom = cast.headliner(host.uid);
  if (!first || !mom) throw new Error('Missing opening throw');
  for (let i = 0; i < 80 && host.ammo > 0; i++) stepOnce(s);
  const second = s.enemies.find(
    (e) => e.kind === 'shot' && e.owner === host.uid && e.uid !== shot.uid,
  );
  if (!second) throw new Error('Missing second egg');
  cast.fire(s, host.uid, second.uid);
  cast.enter(s, second.uid, span);
  cast.update(s, s.time, STEP, span);
  pony.update(s, s.time, STEP, 1);
  const next = lane
    .getChildrenByLabel('dawnEgg')
    .find((node) => node !== first);
  if (!next) throw new Error('Missing second throw');
  assert.equal(first.x, cast.where(shot.uid)?.x);
  assert.equal(next.x, cast.where(second.uid)?.x);
  assert.ok(next.zIndex > mom.zIndex);
  assert.ok(next.zIndex < pony.view.zIndex);
  assert.ok(first.zIndex > pony.view.zIndex);
});
