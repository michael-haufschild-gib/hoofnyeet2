import assert from 'node:assert/strict';
import test from 'node:test';
import { PERCH } from '../../src/sim/combat/blast';
import { placeEnemy } from '../../src/sim/combat/paths';
import { stepScripts } from '../../src/sim/combat/scripts';
import { bossAct, type BossActor } from '../../src/sim/content/bosses';
import { bossAt, plusOneAt, standardRoute } from '../../src/sim/content/realms';
import { createFury } from '../../src/sim/sim';
import { STRIKE } from '../../src/sim/tuning';
import type { Side } from '../../src/sim/types/types';
import { FuryArt } from '../../src/view/art';
import { CastMember } from '../../src/view/players/member';
import { marchingSheep } from '../combat/entrants';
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
