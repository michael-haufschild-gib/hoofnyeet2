import assert from 'node:assert/strict';
import test from 'node:test';
import { PERCH } from '../../src/sim/combat/blast';
import { placeEnemy } from '../../src/sim/combat/paths';
import { stepScripts } from '../../src/sim/combat/scripts';
import { bossAct, type BossActor } from '../../src/sim/content/bosses';
import { bossAt, plusOneAt, standardRoute } from '../../src/sim/content/realms';
import { createFury } from '../../src/sim/sim';
import { STEP, STRIKE } from '../../src/sim/tuning';
import type { Side } from '../../src/sim/types/types';
import { FuryArt } from '../../src/view/art';
import { CastMember } from '../../src/view/players/member';
import { marchingSheep } from '../combat/entrants';
import { bossBout, bossLaunch } from '../combat/late-cast';
import { stepOnce } from '../support/fury-bot';
import { sparringRing } from './rehearsal';
import { shaderCanvas } from '../support/shader-canvas';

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

void test('Brenda releases the second egg in front of her hand while the first keeps the live lane', (t) => {
  const span = 290;
  const { cast, pony, lane } = sparringRing(t, span);
  const { s, host } = bossBout(35);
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
