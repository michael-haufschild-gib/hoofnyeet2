import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { specialCharge } from '../../src/sim/combat/charge';
import { GUARD_TICKS, SPECIAL_TICKS } from '../../src/sim/combat/special';
import type { FuryAction } from '../../src/sim/def';
import { CLUCK_AT } from '../../src/sim/types/special';
import { Litter } from '../../src/view/arena/litter';
import { costumePath } from '../../src/view/players/program';
import type { Show } from '../../src/view/show';
import { SpecialShow } from '../../src/view/specials/special-show';
import type { FuryArt } from '../../src/view/art';
import type { FuryStage } from '../../src/view/stage';
import { knockoutStage } from './knockout';
import { chargedWave, marchingSheep, playButtons } from '../combat/entrants';
import { standsLayout } from '../controls/stand-fixture';
import { theatre } from '../support/theatre';

const GAVEL = CLUCK_AT + 8;

function bill(t: TestContext, uses = GAVEL) {
  const art = theatre(t);
  const decor = new Litter().view;
  const layers = {
    actors: new Litter().view,
    floor: new Litter().view,
    fx: new Litter().view,
    decor,
  };
  const stage = {
    ...layers,
    layout: standsLayout(320, 568),
    shake() {},
  } as unknown as FuryStage;
  t.after(() => {
    for (const layer of Object.values(layers))
      layer.destroy({ children: true, context: true });
  });
  return company(stage, art, uses);
}

function company(stage: FuryStage, art: FuryArt, uses: number) {
  const { decor } = stage;
  const sounds: string[] = [];
  const show = {
    stage,
    cues: { play: (cue: string) => sounds.push(cue) },
    pony: { bodyX: 0, bodyY: -78 },
    cast: { impactClock: 0 },
    front: { pose: () => null },
  } as unknown as Show;
  const cast = new SpecialShow(stage, art);
  const s = chargedWave(uses);
  const draw = (previewing = false) => cast.update(show, s, s.time, previewing);
  const play = (...buttons: FuryAction[]) => {
    const events = playButtons(s, ...buttons);
    for (const e of events) cast.cue(show, e, s.step);
    draw();
    return events.filter((e) => e.type === 'special');
  };
  const judges = () => decor.getChildByLabel('gavelanche');
  const load = () => art.load(costumePath('gavel'));
  return { s, decor, judges, draw, play, sounds, load, art };
}

void test('both legs can finish the charge and spend it together with one silent pair of judges already built', async (t) => {
  const { s, decor, judges, draw, play, sounds, load } = bill(t);
  await load();
  draw();
  assert.equal(judges(), null);
  marchingSheep(s, 10, 1);
  s.tally.hits -= 3;
  draw();
  assert.equal(judges(), null);
  marchingSheep(s, 0, 1);
  play('R');
  assert.equal(specialCharge(s), 3);
  assert.equal(judges(), null);
  draw(true);
  assert.equal(judges(), null);
  draw();
  const pair = judges();
  assert.equal(pair?.visible, false);
  for (let i = 0; i < 15; i++) play();
  decor.addChild(new Litter().view);
  marchingSheep(s, s.time, 1);
  marchingSheep(s, s.time, -1);
  assert.deepEqual(play('L', 'R', 'S', 'S'), [
    { type: 'special', stage: 'ready', id: 'gavel' },
    { type: 'special', stage: 'fire', id: 'gavel' },
  ]);
  assert.equal(decor.children.at(-1), pair);
  assert.equal(judges(), pair);
  assert.equal(pair?.visible, true);
  assert.deepEqual(sounds, []);
});

void test('a late costume prepares in silence behind the train and takes over on the first legal tick', async (t) => {
  const { s, decor, judges, draw, play, sounds, load, art } = bill(
    t,
    GAVEL - 1,
  );
  await art.load(costumePath('runaway'));
  marchingSheep(s, 10, -1);
  marchingSheep(s, 0, 1);
  play('S');
  const train = decor.getChildByLabel('runaway');
  assert.equal(train?.visible, true);
  for (let i = 1; i <= 75; i++) {
    if (i % 15 === 0) {
      marchingSheep(s, s.time, 1);
      play('R', 'S');
    } else play();
  }
  assert.equal(specialCharge(s), 5);
  assert.equal(judges(), null);
  await load();
  draw();
  const pair = judges();
  assert.equal(pair?.visible, false);
  assert.equal(train?.visible, true);
  while (s.step <= SPECIAL_TICKS.runaway) play('S');
  assert.equal(s.meter.special?.id, 'gavel');
  assert.equal(s.meter.special?.startTick, 121);
  assert.equal(train?.visible, false);
  assert.equal(judges(), pair);
  assert.equal(pair?.visible, true);
  assert.deepEqual(sounds, ['clang', 'splinter', 'train-wreck']);
  for (let i = 0; i < 36; i++) play('S');
  draw();
  assert.deepEqual(sounds, ['clang', 'splinter', 'train-wreck', 'bench-slam']);
});

void test('a discarded launch with a missing costume stays silent when the page arrives after expiry', async (t) => {
  const { s, judges, draw, play, load, sounds } = bill(t);
  marchingSheep(s, 10, -1);
  play('S');
  for (let i = 0; i < SPECIAL_TICKS.gavel; i++) playButtons(s);
  await load();
  draw();
  assert.equal(s.meter.special, undefined);
  assert.equal(judges(), null);
  assert.deepEqual(sounds, []);
});

void test('a late gavel plays one accent on arrival and a refund reuses its judges from the first frame', async (t) => {
  const { s, judges, draw, play, load, sounds } = bill(t);
  marchingSheep(s, 10, 1);
  play('S');
  while (s.step < 90) play();
  assert.deepEqual(sounds, []);
  await load();
  draw();
  const pair = judges();
  assert.equal(pair?.visible, true);
  assert.deepEqual(sounds, ['bench-slam']);
  while (s.step < 1 + SPECIAL_TICKS.gavel + GUARD_TICKS) play();
  assert.equal(pair?.visible, false);
  assert.deepEqual(sounds, ['bench-slam', 'bench-slam']);
  marchingSheep(s, s.time - 0.04, -1);
  assert.deepEqual(play('S', 'S'), [
    { type: 'special', stage: 'ready', id: 'gavel' },
    { type: 'special', stage: 'fire', id: 'gavel' },
  ]);
  assert.equal(judges(), pair);
  assert.equal(pair?.visible, true);
  for (let i = 0; i < 36; i++) play();
  assert.deepEqual(sounds, ['bench-slam', 'bench-slam', 'bench-slam']);
});

void test('late gavels finish on the sky and return behind newer props when a rail guest leaves', async (t) => {
  const { stage, art } = await knockoutStage(t, false);
  const { s, decor, draw, play, load, sounds } = company(stage, art, GAVEL);
  const advance = (ticks: number) => {
    for (let i = 0; i < ticks; i++) playButtons(s);
    draw();
    stage.frame(ticks / 120, 0);
  };
  const before = decor.addChild(new Litter().view);
  marchingSheep(s, 10, -1);
  play('S');
  assert.equal(s.meter.special?.id, 'gavel');
  s.phase = 'clear';
  stage.closeUp(114, -86, s.stop);
  advance(20);
  assert.equal(stage.scene.visible, false);
  assert.equal(stage.world.getChildByLabel('gavelanche'), null);
  await load();
  advance(20);
  const judges = stage.world.getChildByLabel('gavelanche');
  if (!judges) throw new Error('Judges hidden behind the knockout');
  assert.equal(
    stage.world.getChildIndex(judges) + 1,
    stage.world.getChildIndex(stage.actors),
  );
  const later = decor.addChild(new Litter().view);
  before.destroy();
  advance(0);
  advance(52);
  advance(37);
  advance(21);
  assert.deepEqual(sounds, ['bench-slam', 'bench-slam', 'bench-slam']);
  assert.equal(judges.visible, false);
  assert.equal(decor.getChildIndex(judges) + 1, decor.getChildIndex(later));
  assert.equal(stage.world.getChildIndex(stage.actors), 0);
});
