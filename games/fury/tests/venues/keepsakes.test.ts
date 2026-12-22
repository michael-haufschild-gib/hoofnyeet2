import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { applyFury } from '../../src/sim/def';
import { specialCost } from '../../src/sim/types/special';
import { STEP } from '../../src/sim/tuning';
import type { ActorId } from '../../src/sim/content/roster';
import { CastView } from '../../src/view/cast';
import { Litter } from '../../src/view/arena/litter';
import { directCombat } from '../../src/view/director';
import type { Show } from '../../src/view/show';
import { PonyView } from '../../src/view/pony-view';
import { marchingSheep } from '../combat/entrants';
import { bossBout, bossLaunch, dislodge } from '../combat/late-cast';
import { fenceSeats, standsLayout } from '../controls/stand-fixture';
import { findPerformer } from '../headliners/rehearsal';
import { stepOnce, perfectBot } from '../support/fury-bot';
import { shaderCanvas } from '../support/shader-canvas';
import { theatre } from '../support/theatre';

function matinee(t: TestContext) {
  shaderCanvas(t);
  const art = theatre(t);
  const lane = new Litter().view;
  const cast = new CastView(lane, lane, art);
  const pony = new PonyView(art);
  lane.addChild(pony.view, pony.shadow);
  t.after(() => {
    cast.clear();
    lane.destroy({ children: true, context: true });
  });
  const show = {
    cast,
    pony,
    arena: { crowd: { cheer() {} } },
    stage: { layout: standsLayout(320, 568), shake() {} },
    ink: { wound() {} },
    gore: { spray() {}, onSmack() {} },
    popups: { show() {} },
    cues: { play() {} },
    roll: () => 0.4,
  } as unknown as Show;
  return { cast, pony, art, show };
}

function wound(stop: number, actor: ActorId) {
  const { s } = bossBout(stop);
  for (let i = 0; i < 800; i++) {
    const hurt = stepOnce(s).find((e) => e.type === 'hurt');
    if (hurt) {
      assert.equal(hurt.actor, actor);
      assert.ok(hurt.hearts > 0);
      return { s, hurt };
    }
    perfectBot(s, (a) => {
      const side = a === 'L' ? -1 : 1;
      if (
        !s.enemies.some(
          (e) => e.actor === actor && e.side === side && e.d < 132,
        )
      )
        applyFury(s, a);
    });
  }
  throw new Error('No wound from ' + actor);
}

void test('a missed factory ricochet or punch sticks to the lip and the next contact spits back the right face', async (t) => {
  const { pony, art, show } = matinee(t);
  for (const actor of ['boiledOrb', 'sugar'] as const) {
    const { s, hurt } = wound(25, actor);
    await art.prepareStop(s.route, s.stop);
    directCombat(show, s, hurt);
    const expected =
      actor === 'boiledOrb'
        ? art.cutout('paddock', 3)
        : art.cutout('orbital', 12);
    const mouth = findPerformer(pony.view, 'mouthful');
    assert.notEqual(expected, art.actor(actor));
    assert.equal(mouth.visible, true);
    assert.ok('texture' in mouth && mouth.texture === expected, actor);
    pony.kick(s, {
      type: 'kick',
      side: hurt.side,
      d: 89,
      y: 0,
      grade: 'perfect',
    });
    const spit = findPerformer(pony.view, 'spitball');
    assert.equal(mouth.visible, false);
    assert.ok('texture' in spit && spit.texture === expected, actor);
    assert.equal(spit.visible, true);
  }
});

void test('a missed cameo preserves the visiting Baron and his candy through a later circuit', async (t) => {
  const { pony, art, show } = matinee(t);
  for (const actor of ['boiledOrb', 'sugar'] as const) {
    const { s, hurt } = wound(50, actor);
    await art.prepareStop(s.route, s.stop);
    directCombat(show, s, hurt);
    const mouth = findPerformer(pony.view, 'mouthful');
    assert.equal(mouth.visible, true);
    assert.ok('texture' in mouth && mouth.texture === art.actor(actor), actor);
  }
});

void test('detached shots keep the live sheep or floret while the other red tomato and late candy stay unchanged', async (t) => {
  const { cast, art } = matinee(t);
  await art.prepareCommon();
  for (const stop of [25, 7, 2, 26]) {
    const { s } = bossBout(stop);
    await art.prepareStop(s.route, s.stop);
    const boss = s.enemies.find(
      (e) =>
        e.actor === (stop === 7 ? 'turkey' : stop === 2 ? 'piano' : 'sugar'),
    );
    if (!boss) throw new Error('Missing shooter');
    if (stop === 7) dislodge(s, boss);
    const round = bossLaunch(s, boss);
    cast.update(s, s.time, STEP, 290);
    const expected =
      stop === 25
        ? art.cutout('paddock', 3)
        : stop === 7
          ? art.cutout('bonebroth', 8)
          : art.actor(round.actor);
    const body = cast.take(round.uid);
    assert.ok(body?.texture === expected, 'stop ' + stop);
    cast.clear();
  }
});

void test('a dribbling bank keeps its snout and ordinary banks and coffin drummers keep their original portraits', async (t) => {
  const { cast, art } = matinee(t);
  await art.prepareCommon();
  for (const stop of [3, 5]) {
    const { s } = bossBout(stop);
    await art.prepareStop(s.route, s.stop);
    const pig = marchingSheep(s, s.time + 0.29, 1);
    pig.kind = 'pinata';
    pig.actor = 'piggy';
    const skeleton = marchingSheep(s, s.time + 0.29, -1);
    skeleton.actor = 'skeleton';
    cast.update(s, s.time, STEP, 290);
    const snout = stop === 3 ? art.cutout('halftime', 7) : art.actor('piggy');
    assert.ok(cast.take(skeleton.uid)?.texture === art.actor('skeleton'));
    assert.ok(cast.take(pig.uid)?.texture === snout, 'stop ' + stop);
    cast.clear();
  }
});

async function refinery(
  t: TestContext,
  uses: number,
  hits: number,
  at: number,
) {
  const seats = await fenceSeats(t, hits, uses);
  const { s, art } = seats;
  s.phase = 'boss';
  s.stop = 25;
  await art.prepareStop(s.route, s.stop);
  const boss = marchingSheep(s, 0.5, 1);
  boss.kind = 'boss';
  boss.actor = 'sugar';
  boss.hp = boss.maxHp = 8;
  boss.path = { type: 'hold', d: 250 };
  boss.next = 10;
  boss.count = 1;
  const round = marchingSheep(s, at, 1);
  round.kind = 'shot';
  round.actor = 'boiledOrb';
  round.owner = boss.uid;
  return { ...seats, round };
}

void test('Dung Fu carries the smoking lamb through a live factory return with all five riders', async (t) => {
  const { play, until, stage, art, round, out } = await refinery(
    t,
    1,
    specialCost(25),
    0.5,
  );
  play('S');
  until(59);
  const strike = play('R');
  assert.ok(strike.some((e) => e.type === 'hit' && e.returned === round.uid));
  until(136);
  const shot = findPerformer(stage.fx, 'five screaming faces');
  assert.equal(shot.visible, true);
  assert.equal(out().length, 5);
  assert.ok('texture' in shot && shot.texture === art.cutout('paddock', 3));
});

void test('a smoking lamb earned on the last charged kick rides the Meat Copter as a lamb', async (t) => {
  const { s, play, until, stage, art, round } = await refinery(t, 2, 0, 0.08);
  s.tally.hits = (s.tally.lastSpecial?.atHit ?? 0) + specialCost(s.stop) - 1;
  assert.ok(play('R').some((e) => e.type === 'kill' && e.uid === round.uid));
  marchingSheep(s, 0.04, -1);
  play('S');
  until(84);
  const piece =
    stage.fx.getChildByLabel('shell', true) ??
    stage.back.getChildByLabel('shell', true);
  assert.ok(piece?.visible);
  assert.ok('texture' in piece && piece.texture === art.cutout('paddock', 3));
});
