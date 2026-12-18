import assert from 'node:assert/strict';
import test from 'node:test';
import sharp from 'sharp';
import { Atlas, gridFrames } from '../../../../packages/render/src/index';
import { bossAct } from '../../src/sim/content/bosses';
import { standardRoute, bossAt } from '../../src/sim/content/realms';
import { actorDef, type ActorId, SHEETS } from '../../src/sim/content/roster';
import { createFury } from '../../src/sim/sim';
import { STEP, STRIKE } from '../../src/sim/tuning';
import type { Side } from '../../src/sim/types/types';
import { FuryArt } from '../../src/view/art';
import { Blows } from '../../src/view/players/impact';
import { CastMember } from '../../src/view/players/member';
import { PonyView } from '../../src/view/pony-view';
import { marchingSheep } from '../combat/entrants';
import { shaderCanvas } from '../support/shader-canvas';
import { shoeTip } from './shoe-tip';

/** Test the actual toe in the rotating round's local coordinates after compression. */
function press(art: FuryArt, actor: ActorId, side: Side, span: number) {
  const s = createFury({ seed: 11 });
  s.phase = 'boss';
  s.pony.aim = side;
  const e = marchingSheep(s, 1, side);
  e.actor = actor;
  e.kind = 'shot';
  e.path = { type: 'lob', span: 1, height: 100, apex: 74 };
  if (actor === 'sun') e.size = 0.3;
  const member = new CastMember(art, s, e, false);
  const pony = new PonyView(art);
  const blows = new Blows();
  const face = actorDef(actor).art;
  const size = 'sheet' in face ? SHEETS[face.sheet] : 1;
  const grid = gridFrames(['round'], size, 1);
  const atlas = new Atlas(art.actor(actor), grid);
  if ('texture' in member.player && actor !== 'sun')
    member.player.texture = atlas.frame('round');
  const d = STRIKE;
  const y = 36;
  s.time = e.at;
  member.place(s, e, s.time, span);
  const grade = 'perfect';
  blows.expect({ type: 'kick', side, d, y, grade });
  const ev = {
    type: 'hit',
    uid: e.uid,
    side,
    kind: 'shot',
    x: d * side,
    y,
    grade,
  } as const;
  blows.land(member, member.flank(side), member.def.h, pony, ev, s.time, false);
  const points = [];
  for (let i = 0; i <= 6; i++) {
    s.time = e.at + i * STEP;
    blows.update(s.time, span);
    pony.update(s, s.time, STEP, 1);
    const foot = shoeTip(pony, side);
    const { x, y: localY } = member.sprite.toLocal(foot);
    points.push({ u: x / size, v: localY / size });
  }
  pony.view.destroy({ children: true });
  pony.shadow.destroy({ context: true });
  member.shadow.destroy({ context: true });
  member.sprite.destroy({ children: true });
  atlas.destroy();
  return points;
}

function* contacts(art: FuryArt, actor: ActorId) {
  for (const side of [-1, 1] as const) {
    for (const span of [290, 580]) yield* press(art, actor, side, span);
  }
}

function onPaint(alpha: Uint8Array, size: number, u: number, v: number) {
  const x = Math.floor(size * (0.5 + u));
  const y = Math.floor(size * (0.5 + v));
  return [0, -9, 9, -9 * size, 9 * size].every(
    (offset) => (alpha[y * size + x + offset] ?? 0) >= 180,
  );
}

void test('the hind shoe stays on solid paint through all six ticks of every rotating encore prop on either lane', async (t) => {
  shaderCanvas(t);
  const art = new FuryArt();
  t.after(() => art.dispose());
  const misses = new Set<string>();
  const route = standardRoute();
  for (let stop = 12; stop < 36; stop++) {
    const actor = bossAct(bossAt(route, stop).actor).round;
    if (!actor) throw new Error('Missing round at stop ' + stop);
    const face = actorDef(actor).art;
    if (!('sheet' in face)) throw new Error('No frame for ' + actor);
    const { sheet, cell } = face;
    const size = SHEETS[sheet];
    const alpha = await sharp('public/arcade/' + sheet + '.webp')
      .extract({
        left: (cell % 3) * size,
        top: Math.floor(cell / 3) * size,
        width: size,
        height: size,
      })
      .extractChannel(3)
      .raw()
      .toBuffer();
    for (const { u, v } of contacts(art, actor)) {
      if (!onPaint(alpha, size, u, v)) misses.add(actor);
    }
  }
  assert.deepEqual([...misses], []);
});

void test('a solar counter on either side places the hoof inside the solid disc through the entire hit', (t) => {
  shaderCanvas(t);
  const art = new FuryArt();
  t.after(() => art.dispose());
  for (const { u, v } of contacts(art, 'sun')) {
    const radius = 2 * Math.hypot(u, v);
    assert.ok(radius < 0.47, 'toe at solar radius ' + radius);
  }
});
