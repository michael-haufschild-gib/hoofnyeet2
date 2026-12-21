import assert from 'node:assert/strict';
import test from 'node:test';
import { LEGACY_MAX_DT } from '../../../../packages/host/src/index';
import { placeEnemy } from '../../src/sim/combat/paths';
import { fireSpecial } from '../../src/sim/combat/special';
import { actorDef } from '../../src/sim/content/roster';
import { FOOTWORK } from '../../src/sim/footwork';
import { STEP } from '../../src/sim/tuning';
import { commandShow } from '../../src/sim/types/command';
import { directCombat } from '../../src/view/director';
import { FootworkShow } from '../../src/view/footwork/performance';
import { actorPath } from '../../src/view/players/program';
import { PonyView } from '../../src/view/pony-view';
import { marchingSheep, playButtons } from '../combat/entrants';
import { knockoutScreen } from '../interval/knockout';
import { bootContact, liveCommand } from '../moves/fixture';
import { shoeTip } from '../rigs/shoe-tip';
import { announcerStage } from '../support/announcer';
import { contactStage } from '../support/contacts';
const { boot, hit, dead } = bootContact;

for (const [side, gap, width, height] of [
  [1, 8, 568, 320],
  [-1, 4, 320, 568],
] as const) {
  void test(`the last gunner shot shares one tank with the hoof at ${120 / gap} Hz and leaves the opposite leg free`, async (t) => {
    const { s, cast, stage, art, step } = await liveCommand(t, null);
    stage.resize(knockoutScreen(width, height));
    const { show, cues } = announcerStage();
    const pony = new PonyView(art);
    stage.actors.addChild(pony.view);
    show.pony = pony;
    show.cast = cast;
    show.pads.press = () => {};
    t.after(() => {
      show.art.dispose();
      pony.shadow.destroy({ context: true });
    });
    await art.load(actorPath('rockette'));
    s.stop = 160;
    const tank = marchingSheep(s, 191 * STEP + 0.155, side);
    tank.actor = 'rockette';
    tank.kind = 'tank';
    tank.hp = tank.maxHp = 3;
    tank.riders = 6;
    if (side < 0) tank.path = { type: 'swoop' };
    fireSpecial(s, 0, { code: 'LLXRR.RX', side: side > 0 ? -1 : 1 });
    step(0, ...s.events.splice(0));
    step(191 - gap);
    placeEnemy(tank, s.time);
    const { span, zoom } = stage.layout;
    cast.update(s, s.time, 0, span);
    pony.update(s, s.time, 0, zoom);
    const body = cast.where(tank.uid);
    if (!body) assert.fail('Missing tank before the shot');
    step(190);
    const volley = playButtons(s, side > 0 ? 'R' : 'L');
    assert.deepEqual(
      volley.flatMap((e) => (e.type === 'hit' ? [e.footwork?.strike] : [])),
      [undefined, 5],
    );
    step(s.step, ...volley);
    for (const e of volley) directCombat(show, s, e, volley);
    const dt = Math.min(gap * STEP, LEGACY_MAX_DT);
    cast.update(s, s.time, dt, span);
    pony.update(s, s.time, dt, zoom);
    const mark = pony.heelAt(side, s.time);
    if (!mark) assert.fail('Lost the direct kick to the gunner');
    const toe = shoeTip(pony, side);
    assert.ok(Math.hypot(toe.x - mark.x, toe.y - mark.y) < 0.01);
    assert.ok(Math.hypot(toe.x - body.x, toe.y - body.y) < 0.01);
    assert.equal(cast.where(tank.uid), null);
    assert.equal(cast.blows.busy(tank.uid), false);
    assert.equal(stage.actors.getChildrenByLabel('rider').length, 6);
    const echoes = stage.actors
      .getChildrenByLabel('contact echo', true)
      .filter((p) => p.visible);
    assert.equal(echoes.length, 1);
    const portrait = echoes[0] ?? assert.fail('Missing gunner victim');
    const seat = stage.actors.toLocal(portrait.getGlobalPosition());
    assert.ok(Math.hypot(seat.x - toe.x, seat.y - toe.y) < 0.01);
    assert.deepEqual(cues, ['kick-good', 'coins-few', 'kill-tank']);
    const turn = playButtons(s, side > 0 ? 'L' : 'R');
    for (const e of turn) directCombat(show, s, e, turn);
    pony.update(s, s.time, STEP, zoom);
    assert.equal(pony.view.scale.x, side);
    const turned = shoeTip(pony, side);
    assert.ok(Math.hypot(turned.x - toe.x, turned.y - toe.y) < 0.01);
  });
}

void test('a borrowed actor ignores stray impacts and never takes a shoe aimed at a different lane or height', (t) => {
  const { s, pony, cast, draw } = contactStage(t);
  const { uid } = marchingSheep(s, STEP, 1);
  const other = marchingSheep(s, STEP, -1);
  draw();
  cast.blows.carried.add(uid);
  cast.blows.carried.add(other.uid);
  cast.blows.expect({ type: 'kick', side: 1, grade: 'good', d: 120, y: 0 });
  const tap = {
    type: 'hit',
    side: 1,
    grade: 'good',
    kind: 'grunt',
    uid,
    x: 120,
    y: 0,
  } as const;
  cast.contact(pony, s, { ...tap, uid: other.uid, side: -1, x: -120 });
  cast.contact(pony, s, { ...tap, uid: other.uid });
  cast.contact(pony, s, { ...tap, y: 32 });
  cast.contact(pony, s, { ...tap, x: 119 });
  cast.contact(pony, s, { ...tap, returned: 42 });
  cast.contact(pony, s, { ...tap, source: 'special' });
  cast.contact(pony, s, { type: 'clang', uid, side: 1 });
  assert.equal(pony.heelAt(-1, s.time), undefined);
  assert.equal(pony.heelAt(1, s.time), undefined);
  cast.contact(pony, s, tap);
  const mark = pony.heelAt(1, s.time);
  if (!mark) assert.fail('No direct contact');
  const seated = cast.where(uid);
  assert.deepEqual([mark.x, mark.y], [seated?.x, seated?.y]);
  assert.equal(cast.blows.busy(uid), false);
  assert.equal(cast.blows.busy(other.uid), false);
});

void test('a sheep passed to the boot keeps its painted scale and earns one splat without a second flying body', async (t) => {
  const { s, step, part, cast, stage } = await liveCommand(t, null);
  const { show, cues } = announcerStage();
  t.after(() => show.art.dispose());
  show.cast = cast;
  const bodies: number[] = [];
  const spray: number[] = [];
  const money: number[] = [];
  Object.assign(show, {
    front: {
      carry(uid: number) {
        bodies.push(uid);
        return true;
      },
    },
  });
  show.gore.spray = (x) => {
    spray.push(x);
  };
  show.popups.award = (e) => {
    if (e.type === 'kill') money.push(e.uid);
  };
  step(55, boot);
  const sheep = marchingSheep(s, s.time + 1.8, -1);
  sheep.size = 1.53;
  const uid = sheep.uid;
  step(233);
  cast.update(s, s.time, 0, stage.layout.span);
  const before = cast.where(uid);
  if (!before) assert.fail('No sheep before the verdict');
  const contact = { ...hit, uid };
  const fall = { ...dead, uid };
  step(234, contact, fall);
  directCombat(show, s, contact);
  directCombat(show, s, fall);
  cast.blows.update(s.time, stage.layout.span);
  cast.blows.update(s.time + 0.2, stage.layout.span);
  assert.deepEqual(bodies, []);
  assert.equal(cast.where(uid), null);
  assert.deepEqual(money, [uid]);
  assert.deepEqual(cues, ['kill-squish']);
  assert.deepEqual(spray, [before.x]);
  assert.equal(part('defendant 1').visible, true);
  assert.equal(before.h, actorDef('sheep').h * sheep.size);
});

void test('every scored seat accepts one actor and reports overflow back to the ordinary exit', async (t) => {
  const { art } = await liveCommand(t, null);
  const show = new FootworkShow(art);
  t.after(() => show.dispose());
  const lamb = art.actor('sheep');
  for (const piece of FOOTWORK) {
    show.start(piece.code, piece.side);
    for (const [strike, blow] of commandShow(piece.code).strikes.entries()) {
      const seats = blow.count === 'all' ? 16 : blow.count;
      for (let i = 0; i < seats; i++)
        assert.equal(
          show.hit(62, 212, 74, lamb, strike),
          true,
          piece.code + ' ' + strike + ' ' + i,
        );
      assert.equal(
        show.hit(62, 212, 74, lamb, strike),
        false,
        piece.code + ' overflow',
      );
    }
    show.stop();
    assert.equal(show.hit(62, 212, 74, lamb, 0), false);
  }
});
