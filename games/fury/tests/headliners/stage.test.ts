import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { PERCH } from '../../src/sim/combat/blast';
import { placeEnemy } from '../../src/sim/combat/paths';
import { createFury } from '../../src/sim/sim';
import { STEP } from '../../src/sim/tuning';
import type { Side } from '../../src/sim/types/types';
import { Litter } from '../../src/view/arena/litter';
import { FuryArt } from '../../src/view/art';
import { CastView } from '../../src/view/cast';
import { PonyView } from '../../src/view/pony-view';
import { marchingSheep } from '../combat/entrants';
import { shoeTip } from '../rigs/shoe-tip';
import { shaderCanvas } from '../support/shader-canvas';

function guest(t: TestContext, side: Side) {
  shaderCanvas(t);
  const s = createFury({ seed: 11 });
  s.phase = 'boss';
  s.pony.aim = side;
  s.stop = 8;
  const e = marchingSheep(s, 0.32, side);
  e.actor = 'turkey';
  e.kind = 'boss';
  e.born = -1;
  e.hp = e.maxHp = 4;
  e.path = { type: 'lunge', span: 0.32, d: PERCH };
  const art = new FuryArt();
  const layer = new Litter().view;
  const floor = new Litter().view;
  const cast = new CastView(layer, floor, art);
  const pony = new PonyView(art);
  layer.addChild(pony.view);
  t.after(() => {
    cast.clear();
    layer.destroy({ children: true });
    floor.destroy({ children: true });
    pony.shadow.destroy({ context: true });
    art.dispose();
  });
  function draw(time: number) {
    s.time = time;
    placeEnemy(e, time);
    cast.update(s, time, STEP, 290);
    pony.update(s, time, STEP, 1);
  }
  draw(0);
  const body = layer.getChildByLabel(e.actor);
  if (!body) throw new Error('Missing guest');
  return { s, e, pony, cast, body, draw };
}

void test('the returning Turkey rows into the strike with both oars and takes the kick on the painted gravy boat', (t) => {
  const { s, e, pony, cast, body, draw } = guest(t, 1);
  const bird = body.getChildByLabel('last-turkey');
  if (!bird) throw new Error('No rowing rig');
  const port = bird.getChildByLabel('port');
  const starboard = bird.getChildByLabel('starboard');
  if (!port || !starboard) throw new Error('Missing oar');
  const start = [port.rotation, starboard.rotation];
  draw(0.19);
  assert.notEqual(port.rotation, start[0]);
  assert.notEqual(starboard.rotation, start[1]);
  const { uid, side, x, y, d } = e;
  const grade = 'good';
  cast.blows.expect({ type: 'kick', side, d, y, grade });
  cast.contact(pony, s, { type: 'hit', uid, side, kind: 'boss', x, y, grade });
  draw(0.19);
  const mark = cast.blows.point(uid);
  if (!mark) throw new Error('No contact');
  const foot = shoeTip(pony, side);
  assert.ok(mark.x < body.x - 45);
  assert.ok(mark.x > 45);
  assert.ok(Math.hypot(mark.x - foot.x, mark.y - foot.y) < 0.01);
  draw(0.28);
  assert.equal(cast.blows.held(uid), false);
  assert.equal(body.getChildByLabel('last-turkey'), bird);
});
