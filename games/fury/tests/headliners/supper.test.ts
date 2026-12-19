import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import type { FuryCue } from '../../src/audio/cues';
import { placeEnemy } from '../../src/sim/combat/paths';
import { createFury } from '../../src/sim/sim';
import { STEP } from '../../src/sim/tuning';
import { Litter } from '../../src/view/arena/litter';
import { FuryArt } from '../../src/view/art';
import { returnSupper } from '../../src/view/banquet/serving';
import { CastView } from '../../src/view/cast';
import { Acts } from '../../src/view/gear/acts';
import { stagePin } from '../../src/view/openers/first/cameo';
import { Player } from '../../src/view/players/player';
import { PonyView } from '../../src/view/pony-view';
import { marchingSheep, playButtons } from '../combat/entrants';
import { bossBout, bossLaunch } from '../combat/late-cast';
import { shoeTip } from '../rigs/shoe-tip';
import { stepOnce } from '../support/fury-bot';
import { shaderCanvas } from '../support/shader-canvas';

function theatre(t: TestContext, span: number) {
  shaderCanvas(t);
  const lane = new Litter().view;
  const floor = new Litter().view;
  const art = new FuryArt();
  const sounds: FuryCue[] = [];
  const cues = { play: (note: FuryCue) => sounds.push(note) };
  const cast = new CastView(lane, floor, art, cues);
  const pony = new PonyView(art);
  lane.addChild(pony.view);
  const extras = new Acts(lane);
  t.after(() => {
    extras.clear();
    cast.clear();
    lane.destroy({ children: true });
    floor.destroy({ children: true });
    pony.shadow.destroy({ context: true });
    art.dispose();
  });
  return {
    stage: { layout: { span } },
    lane,
    art,
    extras,
    cast,
    pony,
    cues,
    sounds,
  };
}

void test('the femur reaches the brass horseshoe at mid-stride and the hoof strikes the moving lid on both sides', (t) => {
  for (const side of [-1, 1] as const) {
    const { cast, lane, pony, sounds } = theatre(t, 290);
    const s = createFury({ seed: 11 });
    s.phase = 'wave';
    s.pony.aim = side;
    const e = marchingSheep(s, 1, side);
    e.actor = 'skeleton';
    const draw = (time: number) => {
      s.time = time;
      placeEnemy(e, time);
      cast.update(s, time, STEP, 290);
      pony.update(s, time, STEP, 1);
    };
    draw(0.1);
    const skeleton = stagePin(lane, 'skeleton');
    const lid = stagePin(skeleton, 'lid');
    const club = stagePin(skeleton, 'thigh');
    const tip = () => lid.toLocal({ x: 42, y: 0 }, club);
    assert.ok(tip().y < -38);
    draw(0.208);
    draw(0.208);
    const strike = tip();
    assert.ok(Math.hypot(strike.x, strike.y) < 2);
    assert.deepEqual(sounds, ['lid-knock']);
    draw(0.96);
    const { uid, x, y, d } = e;
    const grade = 'perfect';
    cast.blows.expect({ type: 'kick', side, d, y, grade });
    cast.contact(pony, s, {
      type: 'hit',
      uid,
      side,
      kind: 'grunt',
      x,
      y,
      grade,
    });
    draw(0.96);
    const mark = lane.toLocal({ x: 13, y: 0 }, lid);
    const shoe = shoeTip(pony, side);
    assert.ok(Math.hypot(mark.x - shoe.x, mark.y - shoe.y) < 0.01);
    assert.deepEqual(sounds, ['lid-knock', 'lid-knock']);
  }
});

void test('a drive threads the skull onto the bloody end of the bone while an ordinary fling keeps its ribcage', (t) => {
  const { art } = theatre(t, 460);
  const body = new Player('drummer', art);
  const rig = body.view;
  t.after(() => rig.destroy());
  body.flail(0.42);
  body.tumble(0.12, false);
  assert.equal(stagePin(rig, 'rack').visible, false);
  assert.equal(stagePin(rig, 'cage').visible, true);
  body.tumble(0.16, true);
  const club = stagePin(rig, 'thigh');
  const skull = stagePin(rig, 'skull');
  const rack = stagePin(rig, 'rack');
  assert.equal(rack.visible, true);
  assert.equal(stagePin(rig, 'cage').visible, false);
  assert.ok(club.scale.x > 2);
  const eye = club.toLocal({ x: 6, y: -19 }, skull);
  assert.ok(Math.abs(eye.x + 10) < 4);
  assert.ok(Math.abs(eye.y) < 5);
  assert.ok(skull.x < rack.x && rack.x < stagePin(rig, 'lid').x);
});

void test('the Turkey lifts the floret over both shoulders and lets go at the projected lob centre', (t) => {
  for (const [seed, span] of [
    [10, 290],
    [11, 530],
  ] as const) {
    const { cast, lane } = theatre(t, span);
    const { s, host } = bossBout(7, seed);
    for (let i = 0; i < 210 && s.time < host.next - 0.188; i++) stepOnce(s);
    cast.update(s, s.time, STEP, span);
    const body = stagePin(lane, 'turkey');
    const oar = stagePin(body, 'starboard');
    const held = stagePin(body, 'loaded');
    assert.equal(held.visible, true);
    const grip = oar.toLocal({ x: 0, y: 0 }, held);
    assert.ok(Math.hypot(grip.x - 58, grip.y + 85) < 0.01);
    cast.update(s, host.next, STEP, span);
    const release = lane.toLocal({ x: 0, y: 0 }, held);
    const shot = bossLaunch(s, host);
    cast.fire(s, host.uid, shot.uid);
    cast.enter(s, shot.uid, span);
    const flying = stagePin(lane, 'tomato');
    assert.equal(held.visible, false);
    assert.equal(stagePin(flying, 'floret').visible, true);
    assert.ok(Math.hypot(flying.x - release.x, flying.y - release.y) < 0.01);
    assert.equal(cast.callout(shot.uid), -352);
  }
});

function counter(t: TestContext, seed: number, span: number) {
  const show = theatre(t, span);
  const { lane, cast, pony } = show;
  const { s, host } = bossBout(7, seed);
  const shot = bossLaunch(s, host);
  for (let i = 0; i < 180 && shot.d > 98; i++) stepOnce(s);
  cast.update(s, s.time, STEP, span);
  const plate = stagePin(lane, 'tomato');
  const boss = stagePin(lane, 'turkey');
  const { side } = shot;
  const cues = playButtons(s, side === 1 ? 'R' : 'L');
  for (const ev of cues) {
    if (ev.type === 'kick') cast.blows.expect(ev);
    if (ev.type === 'hit') cast.contact(pony, s, ev);
    if (ev.type === 'kill')
      cast.blows.after(ev.uid, () => {
        const remains = cast.take(ev.uid, true)?.player;
        if (!remains?.recipient) throw new Error('No recipient');
        assert.equal(remains.recipient, boss);
        assert.equal(remains.view, plate);
        returnSupper(show, plate, boss, side);
      });
  }
  cast.update(s, s.time, STEP, span);
  pony.update(s, s.time, STEP, 1);
  const foot = shoeTip(pony, side);
  const point = cast.blows.point(shot.uid);
  if (!point) throw new Error('Missing held projectile');
  assert.ok(Math.hypot(foot.x - point.x, foot.y - point.y) < 0.01);
  cast.blows.update(s.time + 0.06, span);
  return { ...show, boss, plate, side };
}

void test('a perfect return travels from the shoe into the moving beak and blows one green cloud out of the opposite end', (t) => {
  for (const [seed, span] of [
    [10, 290],
    [11, 530],
  ] as const) {
    const { lane, extras, plate, boss, sounds, side } = counter(t, seed, span);
    const puff = stagePin(lane, 'broccoli cloud');
    assert.equal(puff.visible, false);
    const beak = stagePin(boss, 'squawk');
    boss.x -= 14 * side;
    extras.update(0.146);
    const bite = lane.toLocal({ x: -26, y: -52 }, beak);
    const bitePoint = lane.toLocal({ x: 0, y: -21 }, plate);
    assert.ok(Math.hypot(bitePoint.x - bite.x, bitePoint.y - bite.y) < 4);
    extras.update(0.068);
    assert.equal(stagePin(plate, 'floret').visible, false);
    assert.equal(puff.visible, true);
    const rump = lane.toLocal({ x: 58, y: -8 }, stagePin(boss, 'breast'));
    assert.ok(Math.hypot(puff.x - rump.x, puff.y - rump.y) < 2);
    extras.update(0.19);
    assert.ok(Math.abs(puff.x) < span - 50);
    extras.update(0.24);
    assert.deepEqual(sounds, ['green-cloud']);
    extras.update(0.2);
    assert.equal(plate.destroyed, true);
    assert.equal(lane.getChildByLabel('return to sender'), null);
  }
});

void test('the piano fires a tomato with its original face and never loads broccoli', (t) => {
  const { lane, cast } = theatre(t, 290);
  const { s, host } = bossBout(2);
  const shot = bossLaunch(s, host);
  assert.equal(shot.actor, 'tomato');
  cast.update(s, s.time, STEP, 290);
  const tomato = stagePin(lane, 'tomato');
  assert.equal(tomato.getChildByLabel('floret', true), null);
  assert.equal(tomato.getChildByLabel('tomato')?.label, 'tomato');
});
