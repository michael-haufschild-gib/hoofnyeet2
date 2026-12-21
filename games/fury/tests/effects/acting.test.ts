import assert from 'node:assert/strict';
import test, { before, type TestContext } from 'node:test';
import { lungeSpan, placeEnemy } from '../../src/sim/combat/paths';
import { lobSpan, stepScripts } from '../../src/sim/combat/scripts';
import { REALMS } from '../../src/sim/content/realms';
import type { RealmDef } from '../../src/sim/content/companies';
import { actorDef } from '../../src/sim/content/roster';
import type { Side } from '../../src/sim/types/types';
import { createFury } from '../../src/sim/sim';
import { Litter } from '../../src/view/arena/litter';
import { FuryArt } from '../../src/view/art';
import { CastView } from '../../src/view/cast';
import { windingUp } from '../../src/view/players/motion';
import { marchingSheep } from '../combat/entrants';
import { bookCompany } from '../../src/view/openers/booking';

before(() => bookCompany());

function troupe(t: TestContext) {
  const art = new FuryArt();
  const performers = new Litter().view;
  const floor = new Litter().view;
  const cast = new CastView(performers, floor, art);
  const s = createFury({ seed: 11 });
  t.after(() => {
    cast.clear();
    assert.equal(floor.children.length, 0);
    performers.destroy({ children: true });
    floor.destroy({ children: true });
    art.dispose();
  });
  return { s, performers, cast };
}

function pitch(t: TestContext, realm: RealmDef, side: Side) {
  const { s, cast, performers } = troupe(t);
  s.route = [realm.id];
  const e = marchingSheep(s, 1, side);
  e.kind = 'thrower';
  const name = realm.cast.thrower[0];
  if (!name) throw new Error('missing thrower in ' + realm.id);
  e.actor = name;
  e.path = { type: 'hold', d: 250 };
  e.next = 0.998 + lobSpan(s.grid.beat);
  e.ammo = 2;
  placeEnemy(e, 1);
  cast.update(s, 1, 0.01, 290);
  const body = performers.children.find((child) => child.label === name);
  const held = body?.children.find((child) => child.label === realm.shot);
  if (!held || !body) throw new Error('Missing ' + realm.shot + ' in ' + name);
  const x = body.x + body.scale.x * held.x;
  const y = body.y + body.scale.y * held.y;
  const width = body.scale.x * held.scale.x;
  s.time = 1;
  stepScripts(s);
  const shot = s.enemies.find((child) => child.owner === e.uid);
  if (!shot) throw new Error('No ' + realm.shot);
  cast.fire(s, e.uid, shot.uid);
  cast.update(s, 1, 0, 290);
  const live = performers.children.find((child) => child.label === realm.shot);
  assert.equal(live, held);
  assert.ok(
    Math.abs(held.x - x) < 0.01 && Math.abs(held.y - y) < 0.01,
    name + ' releases from the hand',
  );
  assert.ok(
    Math.abs(held.scale.x - width) < 0.0001,
    name + ' keeps size and facing',
  );
  assert.equal(body.children.includes(held), false);
  let prior = Math.abs(held.x);
  for (let i = 1; i <= 35; i++) {
    const at = 1 + (i / 35) * (shot.at - 1);
    cast.update(s, at, (shot.at - 1) / 35, 290);
    const next = Math.abs(held.x);
    assert.ok(
      next < prior,
      name + ' lob at ' + i + ' from ' + prior + ' to ' + next,
    );
    prior = next;
  }
  const landed = held.x;
  assert.equal(held.scale.y, actorDef(realm.shot).h / 100);
  cast.clear();
  assert.equal(held.destroyed, true);
  return landed;
}

void test('a held round flies out of the same hand on either side and never reverses through its owner', (t) => {
  for (const realm of REALMS)
    for (const side of [-1, 1] as const)
      assert.ok(Math.abs(pitch(t, realm, side) - 92 * side) < 0.01, realm.id);
});

void test('the first Combine finishes winding up when its slow lunge starts moving', () => {
  const s = createFury({ seed: 11 });
  const e = marchingSheep(s, 1, 1);
  e.kind = 'boss';
  e.actor = 'baler';
  e.path = { type: 'lunge', d: 250, span: lungeSpan(0) };
  assert.equal(windingUp(e, 0.3), true);
  assert.equal(windingUp(e, 0.32), false);
});

void test('a departing King Bidet leaves the boss lane behind and takes his bow under the score paddles', (t) => {
  const { s, cast } = troupe(t);
  const e = marchingSheep(s, 1.5, 1);
  e.kind = 'boss';
  e.actor = 'lobster';
  e.path = { type: 'lunge', d: 250, span: lungeSpan(0) };
  cast.update(s, 0.7, 1 / 120, 290);
  const king = cast.depart(e.uid);
  if (!king) throw new Error('Missing King Bidet');
  t.after(() => king.view.destroy());
  assert.equal(king.view.zIndex, 0);
});

void test('the bomber and boss signal danger without cycling brightness during windup', (t) => {
  for (const kind of ['bomber', 'boss'] as const) {
    const { s, cast, performers } = troupe(t);
    const e = marchingSheep(s, 1.5, 1);
    e.kind = kind;
    e.actor = kind === 'boss' ? 'baler' : 'tnt';
    if (kind === 'boss') e.path = { type: 'lunge', d: 250, span: lungeSpan(0) };
    const tint = new Set();
    for (let tick = 28; tick <= 78; tick++) {
      cast.update(s, tick / 120, 1 / 120, 290);
      const body = performers.children.find((view) => view.label === e.actor);
      if (!body) throw new Error(e.actor + ' vanished');
      tint.add(body.tint);
    }
    assert.equal(tint.size, 1);
  }
});
