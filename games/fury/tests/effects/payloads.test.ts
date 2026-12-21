import assert from 'node:assert/strict';
import test, { before, type TestContext } from 'node:test';
import { bookRoadshow } from '../../src/view/players/booking';
import { placeEnemy } from '../../src/sim/combat/paths';
import { actorDef } from '../../src/sim/content/roster';
import { venueAt } from '../../src/sim/content/venues';
import { STEP, STRIKE } from '../../src/sim/tuning';
import type { Side } from '../../src/sim/types/types';
import { Litter } from '../../src/view/arena/litter';
import { FuryArt } from '../../src/view/art';
import { CastView } from '../../src/view/cast';
import { Acts } from '../../src/view/gear/acts';
import { stageMachinery } from '../../src/view/players/machinery';
import { booking } from '../../src/view/players/roles';
import { laneDepth, laneRise } from '../../src/view/players/runway';
import { PonyView } from '../../src/view/pony-view';
import type { Show } from '../../src/view/show';
import { marchingSheep } from '../combat/entrants';
import { stageWave, venueTick } from '../combat/venue-run';
import { shoeTip } from '../rigs/shoe-tip';
import { shaderCanvas } from '../support/shader-canvas';

before(() => bookRoadshow());

const PORTERS = [13, 17, 21, 26, 28, 32];
const SPRINGS = [15, 18, 24, 25, 30, 34];
const PUMPS = [16, 19, 22, 29, 31, 36];
const SIDES = [-1, 1] as const;

function resident(t: TestContext, level: number, side: Side) {
  shaderCanvas(t);
  const s = stageWave(level);
  const act = venueAt(s.route, s.stop).resident;
  if (!act) throw new Error('Missing act on ' + level);
  const e = marchingSheep(s, STEP, side);
  e.kind = act.kind;
  e.actor = act.actor;
  e.hard = true;
  const art = new FuryArt();
  const actors = new Litter().view;
  const floor = new Litter().view;
  const effects = new Litter().view;
  const cast = new CastView(actors, floor, art);
  const pony = new PonyView(art);
  const extras = new Acts(effects);
  const machinery = new Acts(floor);
  const span = side === 1 ? 290 : 640;
  const show = {
    art,
    cast,
    extras,
    machinery,
    stage: { layout: { span } },
    roll: () => 0.5,
  } as unknown as Show;
  let prior = 0;
  function draw() {
    const dt = s.time - prior;
    cast.update(s, s.time, dt, span);
    pony.update(s, s.time, dt, 1);
    extras.update(dt);
    machinery.update(dt);
    prior = s.time;
  }
  function kick() {
    for (const ev of venueTick(s, side === 1 ? 'R' : 'L')) {
      if (ev.type === 'kick') {
        cast.blows.expect(ev);
        pony.kick(s, ev);
      }
      if (ev.type === 'hit') cast.contact(pony, s, ev);
      if (ev.type === 'kill') cast.blows.after(ev.uid, () => cast.take(ev.uid));
      if (ev.type === 'stage') stageMachinery(show, s, ev);
    }
    assert.equal(s.tally.hits, 1);
  }
  t.after(() => {
    extras.clear();
    machinery.clear();
    cast.clear();
    for (const view of [effects, actors, floor, pony.view])
      view.destroy({ children: true });
    pony.shadow.destroy({ context: true });
    art.dispose();
  });
  draw();
  const body = actors.getChildByLabel(act.actor);
  if (!body) throw new Error('Missing ' + act.actor);
  const scene = { actors, effects, floor, cast, pony, span };
  return { ...scene, s, e, act, body, kick, draw, show };
}

function mounted(t: TestContext, level: number, side: Side) {
  const stage = resident(t, level, side);
  const { body, act } = stage;
  if (!act.partner) throw new Error('Missing load for ' + act.actor);
  const load = body.getChildByLabel(act.partner);
  if (!load) throw new Error(act.actor + ' entered without ' + act.partner);
  const point = () => ({
    x: body.x + body.scale.x * load.x,
    y: body.y + body.scale.y * load.y,
    w: body.scale.x * load.scale.x,
    h: body.scale.y * load.scale.y,
  });
  return { ...stage, load, point, partner: act.partner };
}

function near(actual: number, expected: number) {
  assert.ok(
    Math.abs(actual - expected) < 0.001,
    actual + ' instead of ' + expected,
  );
}

void test('each mounted act enters with its own moving load at the named joint and keeps the tin above the pair', (t) => {
  for (const level of [...PORTERS, ...SPRINGS])
    for (const side of SIDES) {
      const { act, actors, body, load, point, partner, cast } = mounted(
        t,
        level,
        side,
      );
      const socket = booking(act.actor).plan.muzzle;
      if (!socket) throw new Error('No grip on ' + act.actor);
      const [name, x, y] = socket;
      const joint = body.getChildByLabel(name, true);
      if (!joint) throw new Error('No ' + name);
      const hand = joint.toGlobal({ x, y });
      const at = point();
      near(at.x, hand.x);
      near(at.y, hand.y);
      near(at.h, actorDef(partner).h / 100);
      near(at.w, side * at.h);
      const tin = actors.children.find((c) => c.zIndex === body.zIndex + 0.5);
      if (!tin) throw new Error('No tin on ' + act.actor);
      assert.ok(tin.y < Math.min(body.y, at.y) - 18, act.actor);
      cast.clear();
      assert.equal(load.destroyed, true);
    }
});

void test('armor rides the moving crown above each face through a full stride in both lanes', (t) => {
  const faces = [
    [18, 'skull', 32],
    [26, 'yolk', 26],
    [22, 'face', 25],
    [36, 'bill', 32],
  ] as const;
  for (const [level, name, brow] of faces)
    for (const side of SIDES) {
      const { s, e, cast, body, actors, span } = resident(t, level, side);
      e.at = 1;
      e.v = 290;
      const joint = body.getChildByLabel(name, true);
      const tin = actors.children.find((c) => c.zIndex === body.zIndex + 0.5);
      if (!joint || !tin) throw new Error('Missing armored ' + name);
      const pin = joint.toLocal(tin.position);
      assert.ok(pin.y <= -brow, e.actor + ' visor covers the eyes at ' + pin.y);
      assert.equal(Math.sign(tin.scale.x), side);
      const lean = tin.rotation;
      let wobble = 0;
      for (let i = 1; i <= 30; i++) {
        cast.update(s, i / 30, 1 / 30, span);
        const at = joint.toLocal(tin.position);
        near(at.x, pin.x);
        near(at.y, pin.y);
        wobble = Math.max(wobble, Math.abs(tin.rotation - lean));
      }
      assert.ok(wobble > 0.03, e.actor + ' has a frozen visor');
    }
});

void test('a bearer hands the same wriggling load to the missile at the compressed grip and clears both rigs', (t) => {
  for (const level of PORTERS)
    for (const side of SIDES) {
      const { s, span, effects, body, load, point, kick, draw, partner } =
        mounted(t, level, side);
      const seat = { x: load.x, y: load.y, w: load.scale.x, h: load.scale.y };
      const start = point();
      kick();
      assert.equal(effects.getChildByLabel(partner), load);
      assert.equal(body.children.includes(load), false);
      near(load.x, body.x + seat.x * body.scale.x);
      near(load.y, body.y + seat.y * body.scale.y);
      near(load.scale.x, seat.w * body.scale.x);
      near(load.scale.y, seat.h * body.scale.y);
      assert.equal(load.rotation, 0);
      const root = load.children[0];
      if (!root) throw new Error('Lost moving parts');
      const posed = () => root.children.map((c) => [c.x, c.y, c.rotation]);
      const first = posed();
      for (let i = 1; i <= 12; i++) venueTick(s);
      draw();
      const missile = s.missiles.find((m) => m.actor === partner);
      if (!missile) throw new Error('Lost drive');
      const depth = laneDepth(span, missile.d);
      near(load.x, side * (missile.d - depth));
      near(load.y, -47 - laneRise(depth));
      near(load.scale.x, side * start.h);
      assert.notDeepEqual(posed(), first, partner);
      assert.equal(load.destroyed, false);
      for (let i = 1; i <= 68; i++) venueTick(s);
      draw();
      assert.equal(body.destroyed, true);
      assert.equal(root.destroyed, true);
      assert.equal(effects.children.length, 0);
    }
});

void test('each spring holds the same prize through the heel squeeze then launches it into the scheduled catch on either side', (t) => {
  for (const level of SPRINGS)
    for (const side of SIDES) {
      const { s, e, body, actors, load, point, kick, draw, partner } = mounted(
        t,
        level,
        side,
      );
      kick();
      draw();
      assert.equal(e.actor, partner);
      const path = e.path;
      if (path.type !== 'arc') throw new Error('Missing flight');
      for (let i = 1; i <= 6; i++) {
        venueTick(s);
        draw();
        assert.equal(load.parent, body);
      }
      const last = point();
      venueTick(s);
      draw();
      assert.equal(body.destroyed, true);
      assert.equal(actors.getChildByLabel(partner), load);
      assert.equal(
        actors.children.filter((c) => c.label === partner).length,
        1,
      );
      assert.ok(Math.hypot(load.x - last.x, load.y - last.y) < 34, partner);
      near(load.scale.y, actorDef(partner).h / 100);
      assert.equal(Math.sign(load.scale.x), side);
      while (s.time < path.at + path.span * 0.46) venueTick(s);
      draw();
      near(load.x, e.x);
      near(load.y, ((e.uid * 7) % 5) * 3 - e.y - actorDef(partner).h * 0.47);
      assert.equal(path.span / STEP, 50);
      while (s.step < 51) venueTick(s);
      assert.equal(e.path.type, 'march');
      draw();
      near(load.x, -side * STRIKE);
      assert.equal(Math.sign(load.scale.x), -side);
      const caught = venueTick(s, side === 1 ? 'L' : 'R').find(
        (ev) => ev.type === 'kill',
      );
      assert.equal(caught?.actor, partner);
    }
});

void test('each bellows blows through its joints on impact and the moving contact stays glued to the heel', (t) => {
  for (const level of PUMPS)
    for (const side of SIDES) {
      const { s, e, pony, body, kick, draw } = resident(t, level, side);
      const [name, x, y] = booking(e.actor).plan.contact;
      const face = body.getChildByLabel(name, true);
      if (!face) throw new Error('No face on ' + e.actor);
      const start = face.x;
      let far = start;
      kick();
      for (let i = 0; i <= 6; i++) {
        if (i) venueTick(s);
        draw();
        const impact = face.toGlobal({ x, y });
        far = Math.min(far, face.x);
        const shoe = shoeTip(pony, side);
        near(shoe.x, impact.x);
        near(shoe.y, impact.y);
      }
      assert.ok(far < start - 7, e.actor + ' failed to exhale');
    }
});

void test('a long drive with Rubber Bones carries one living parcel to the second lane and follows the actual rebound', (t) => {
  const { s, kick, draw, load, span, effects } = mounted(t, 28, 1);
  s.mods.rubber = true;
  s.mods.driveSpan = 1.5;
  const vault = new Set<number>();
  kick();
  for (let i = 0; i < 65; i++) {
    venueTick(s);
    if (i % 4 !== 0) continue;
    draw();
    if (s.missiles[0]?.bounced && Math.abs(load.x) < span && load.y < -120)
      vault.add(Math.sign(load.x));
  }
  assert.deepEqual(
    [...vault],
    [1, -1],
    'Phone missed a leg of the vault at 30 fps',
  );
  const rebound = s.missiles.find((m) => m.bounced);
  if (!rebound) throw new Error('Lost rebound');
  assert.equal(rebound.side, -1);
  assert.equal(rebound.actor, 'eggParcel');
  assert.deepEqual(
    effects.children.map((v) => v.label),
    ['eggParcel'],
  );
  near(load.x, laneDepth(span, rebound.d) - rebound.d);
  assert.equal(load.alpha, 1);
  for (let i = 0; i < 32; i++) venueTick(s);
  draw();
  assert.equal(load.destroyed, true);
});

void test('a short Rubber Bones return that bowls over two sheep between phone draws still vaults into their lane', (t) => {
  const { s, kick, draw, load } = mounted(t, 28, 1);
  s.mods.rubber = true;
  kick();
  marchingSheep(s, 0.175, -1);
  marchingSheep(s, 0.232, -1);
  let kills = 0;
  let crossed = false;
  for (let i = 0; i <= 39; i++) {
    for (const ev of venueTick(s))
      if (ev.type === 'kill' && ev.cause === 'drive') kills++;
    if (i % 6 !== 3) continue;
    draw();
    assert.equal(
      s.missiles.some((m) => m.bounced),
      false,
    );
    if (load.x < 0 && load.alpha > 0.5) crossed = true;
  }
  assert.equal(kills, 2);
  assert.equal(crossed, true);
});

void test('an elevated rider keeps its grate beneath its projected feet as the geyser opens on a phone', (t) => {
  const { show, s, e, body, cast, floor } = resident(t, 17, 1);
  e.at = (290 - STRIKE) / e.v;
  e.lift = true;
  placeEnemy(e, 0);
  cast.update(s, 0, 0, 290);
  stageMachinery(show, s, {
    type: 'stage',
    action: 'lift',
    source: e.uid,
    uid: e.uid,
    side: 1,
    x: e.x,
    y: e.y,
  });
  const grate = floor.getChildByLabel('machinery-4');
  if (!grate) throw new Error('Missing grate');
  assert.equal(grate.x, body.x);
  near(grate.y, body.y + e.y + actorDef(e.actor).h * 0.47 + 7);
});
