import assert from 'node:assert/strict';
import test, { before, type TestContext } from 'node:test';
import { PERCH } from '../../src/sim/combat/blast';
import { placeEnemy } from '../../src/sim/combat/paths';
import { createFury } from '../../src/sim/sim';
import { STEP } from '../../src/sim/tuning';
import type { Enemy, FuryState, Side } from '../../src/sim/types/types';
import { bossBout } from '../combat/late-cast';
import { knockoutScreen } from '../interval/knockout';
import { CastMember } from '../../src/view/players/member';
import { Headliner } from '../../src/view/headliners/headliner';
import { headlinerRoom } from '../../src/view/headliners/dais';
import { fitLayout, type Layout } from '../../src/view/stage';
import { HeadlinerPerformance } from '../../src/view/headliners/performance';
import { hasAct } from '../../src/sim/content/bosses';
import { BARREL_LIFT } from '../../src/sim/combat/supers';
import { Litter } from '../../src/view/arena/litter';
import { FuryArt } from '../../src/view/art';
import { CastView } from '../../src/view/cast';
import { PonyView } from '../../src/view/pony-view';
import { marchingSheep } from '../combat/entrants';
import { shoeTip } from '../rigs/shoe-tip';
import { shaderCanvas } from '../support/shader-canvas';
import { bookCompany } from '../../src/view/openers/booking';

before(() => bookCompany());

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

const REMNANTS: Partial<Record<Enemy['actor'], string>> = {
  organCart: 'bicep',
  floss: 'spun molar',
  popcorn: 'wig',
  frostbite: 'severed goose',
  blender: 'eggshell',
  toasterBoss: 'drumstick',
  shitbeard: 'hubcap',
  maitre: 'pie tin',
  widow: 'bacon face',
  dove: 'wet sheet',
  rites: 'last leg',
  cuckoo: 'professor',
  rent: 'milk tooth',
  sugar: 'chopstick',
  claw: 'loose talon',
  postmaster: 'express parcel',
  ray: 'charred feather',
  exorcyst: 'shroud',
  codfish: 'guppy',
  chef: 'yolk eye',
  granny: 'last wave',
  forceps: 'shin',
  sphincter: 'cherry',
};

function exposed(node: CastMember['sprite'] | null): boolean {
  return !node || (node.visible && node.alpha > 0 && exposed(node.parent));
}

function firstPiece(
  art: FuryArt,
  s: FuryState,
  e: Enemy,
  returning: boolean,
  fit: Layout,
) {
  const actor = new CastMember(art, s, e, returning);
  const arc = e.path;
  const lead = actor.player;
  const name =
    e.actor === 'sugar' && !returning ? 'spun wool' : REMNANTS[e.actor];
  if (!name || arc.type !== 'arc' || !(lead instanceof Headliner))
    throw new Error('Missing stage for ' + e.actor);
  try {
    const piece = actor.sprite
      .getChildrenByLabel(name, true)
      .find((c) => 'texture' in c);
    if (!piece) throw new Error('Missing ' + name);
    function place(tick: number) {
      actor.place(
        s,
        e,
        e.born + tick * STEP,
        fit.span,
        false,
        headlinerRoom(fit),
      );
    }
    // Find the first exposed frame independently of the authored and retimed cue lists.
    let low = 0;
    let high = Math.ceil((0.65 * arc.span) / STEP);
    while (high - low > 1) {
      const tick = Math.floor((low + high) * 0.5);
      place(tick);
      if (exposed(piece)) high = tick;
      else low = tick;
    }
    place(low);
    assert.equal(exposed(piece), false, name);
    place(high);
    assert.equal(exposed(piece), true, name);
    const pivot = piece.toGlobal({ x: 0, y: 0 });
    assert.ok(Math.abs(pivot.x) < fit.span, name);
    const y = fit.ground + pivot.y * fit.zoom;
    assert.ok(y > 0 && y < fit.play, name);
    assert.ok(Math.abs(lead.entrance - (high * STEP) / arc.span) < 1e-10);
    place(high + 9);
    assert.equal(exposed(piece), true, name);
    return high;
  } finally {
    lead.dispose();
    actor.shadow.destroy({ context: true });
  }
}

void test('every late pair shows each victim on its own frame even at twelve draws per second', (t) => {
  shaderCanvas(t);
  const art = new FuryArt();
  t.after(() => art.dispose());
  const phone = fitLayout(knockoutScreen(320, 568)),
    wide = fitLayout(knockoutScreen(568, 320));
  let bills = 0;
  for (let stop = 34; stop < 200; stop++) {
    const { s, host } = bossBout(stop);
    const other = s.enemies[1];
    if (other?.kind !== 'boss') continue;
    bills++;
    const first = firstPiece(art, s, host, false, phone);
    const second = firstPiece(art, s, other, true, phone);
    assert.equal(firstPiece(art, s, host, false, wide), first);
    assert.equal(firstPiece(art, s, other, true, wide), second);
    assert.ok(
      Math.abs(first - second) >= 10,
      'Level ' + (stop + 1) + ' at ' + first + ' and ' + second,
    );
    if (stop === 44) assert.deepEqual([first, second], [53, 64]);
    if (stop === 177) assert.deepEqual([first, second], [53, 42]);
  }
  assert.equal(bills, 152);
});
void test('only the guest debut shifts before the lift and all tosses retain the original pose and loaded round', () => {
  const changed = new Set<string>();
  for (let stop = 0; stop < 200; stop++) {
    const { s } = bossBout(stop);
    const e = s.enemies[1];
    if (e?.path.type !== 'arc' || !hasAct(e.actor)) continue;
    const original = new HeadlinerPerformance(e.actor);
    const live = new HeadlinerPerformance(e.actor, true);
    for (const phase of [0, 0.39, 0.54, BARREL_LIFT, 0.77, 0.92, 1]) {
      const time = e.path.at + phase * e.path.span;
      original.update(s, e, time);
      live.update(s, e, time);
      assert.equal(live.entrance, original.entrance);
      assert.equal(live.loaded, original.loaded);
      if (stop >= 34 && phase > 0 && phase < BARREL_LIFT) {
        if (live.pose.world.some((v, i) => v !== original.pose.world[i]))
          changed.add(e.actor);
        continue;
      }
      assert.deepEqual(live.pose.world, original.pose.world);
      assert.deepEqual(live.contact, original.contact);
      assert.deepEqual(live.muzzle, original.muzzle);
    }
  }
  assert.equal(changed.size, 19);
});
