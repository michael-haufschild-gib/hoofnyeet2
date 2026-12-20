import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { bitmapTexture } from '../../../../packages/render/src/index';
import { FakeBitmap } from '../../../../packages/testkit/src/index';
import type { Rank } from '../../src/sim/types/types';
import { gradeLevel } from '../../src/sim/gear/rank';
import { createFury } from '../../src/sim/sim';
import { GADGETS, PERK_IDS } from '../../src/sim/types/perk-ids';
import { Litter } from '../../src/view/arena/litter';
import { FuryArt } from '../../src/view/art';
import { Banner } from '../../src/view/banner';
import { directCombat } from '../../src/view/director';
import { FightPurse } from '../../src/view/controls/purse';
import { Acts } from '../../src/view/gear/acts';
import { seatJudges } from '../../src/view/gear/judges';
import { lootFountain, junkShower } from '../../src/view/gear/loot';
import type { Show } from '../../src/view/show';
import { directShow } from '../../src/view/showrunner';
import { letteringCanvas, posterLines } from '../support/lettering';
import { standsLayout } from '../controls/stand-fixture';

function panel(t: TestContext, rank?: Rank, scheduled = false) {
  const layer = new Litter().view;
  const extras = new Acts(layer);
  const back = new Litter().view;
  const machinery = new Acts(back);
  const art = new FuryArt();
  const cell = bitmapTexture(new FakeBitmap(144, 144), 'court');
  t.mock.method(art, 'cutout', () => cell);
  const cues: string[] = [];
  const world = new Litter().view;
  const stage = {
    layout: standsLayout(320, 568),
    world,
    actors: world.addChild(layer),
  };
  const banner = new Banner();
  const purse = new FightPurse();
  const show = {
    hud: { purse },
    banner,
    arena: { crowd: { rave: (n: number) => cues.push('rave ' + n) } },
    art,
    extras,
    stage,
    machinery,
    roll: () => 0.25,
    cues: { play: (id: string) => cues.push(id) },
  } as unknown as Show;
  const joint = (name: string) => {
    const found = layer.getChildByLabel(name, true);
    if (!found) throw new Error('No ' + name);
    return found;
  };
  t.after(() => {
    purse.destroy({ children: true });
    banner.view.destroy({ children: true });
    machinery.clear();
    back.destroy({ children: true });
    extras.clear();
    world.destroy({ children: true });
    cell.destroy(true);
    art.dispose();
  });
  if (scheduled && rank) {
    const s = createFury({ seed: 11 });
    s.phase = 'clear';
    directShow(show, s, { type: 'rank', grade: rank, coins: 15, hat: null });
    directShow(show, s, { type: 'phase', phase: 'clear' });
  } else if (rank) seatJudges(show, rank);
  return { layer, extras, cues, joint, stage, show, back };
}

void test('the winning blow owns the stage through recoil and breakup before the bell, crowd and judging panel answer', (t) => {
  const { extras, layer, cues, back } = panel(t, 'S', true);
  assert.equal(layer.children.length, 0);
  extras.update(0.49);
  assert.deepEqual(cues, []);
  extras.update(0.01);
  extras.update(0);
  assert.deepEqual(cues, ['clear']);
  extras.update(0.19);
  assert.deepEqual(cues, ['clear', 'last-bell']);
  extras.update(0.55);
  assert.deepEqual(cues, ['clear', 'last-bell', 'rave 3', 'boss-cheer']);
  assert.equal(layer.children.length, 0);
  assert.equal(back.children.length, 0);
  extras.update(0.02);
  assert.deepEqual(cues, [
    'clear',
    'last-bell',
    'rave 3',
    'boss-cheer',
    'judges',
  ]);
  assert.equal(layer.children[0]?.label, 'bench');
  assert.equal(back.children.length, 26);
  const hitched = panel(t, 'S', true);
  hitched.extras.update(1.26);
  assert.deepEqual(hitched.cues, cues);
  extras.update(2.16);
  assert.equal(layer.children.length, 0);
});

void test('resetting before the breakup cancels the entire delayed victory and its sound', (t) => {
  const { extras, cues, layer, back } = panel(t, 'S', true);
  extras.update(0.49);
  extras.clear();
  extras.update(5);
  assert.deepEqual(cues, []);
  assert.equal(layer.children.length, 0);
  assert.equal(back.children.length, 0);
});

void test('a 100K finish pins dirty money to the Admiral without delaying the B verdict on a small phone', (t) => {
  letteringCanvas(t);
  const { show, stage, extras, joint, layer } = panel(t);
  const perks = [...PERK_IDS, ...GADGETS, ...GADGETS];
  const s = createFury({ seed: 11, perks });
  s.stop = 84;
  s.phase = 'clear';
  s.checkpoint.tally.coins = 99980;
  s.tally.coins = 99980;
  s.tally.whiffs = 12;
  gradeLevel(s);
  for (const ev of s.events) if (ev.type === 'rank') directShow(show, s, ev);
  for (const layout of [stage.layout, standsLayout(568, 320)]) {
    show.banner.update(s, layout, 0.1);
    const lines = posterLines(show.banner.view.children);
    assert.deepEqual(
      lines.map((line) => line.text.replaceAll('\n', ' ')),
      ['RANK B', '100K COIN CLUB! • 20 FOR STYLE'],
    );
    for (const line of lines)
      assert.ok(line.width <= layout.sky.right - layout.sky.left + 0.01);
  }
  extras.update(1.25 + 1.22);
  const label = joint('toilet').getChildByLabel('score', true);
  assert.equal(label && 'text' in label && label.text, 'DIRTY\nMONEY');
  const coin = joint('dirty money');
  const pile = joint('meringue');
  assert.equal(coin.parent, pile);
  const start = pile.x;
  extras.update(0.38);
  assert.equal(pile.visible, true);
  assert.ok(pile.x < start - 25);
  extras.update(0.57);
  assert.equal(coin.destroyed, true);
  assert.equal(layer.children.length, 0);
});

void test('the wigged panel keeps every grade on its own raised paddles through a rotation', (t) => {
  for (const [rank, expected] of [
    ['S', ['10', '10', '10', 'ROYAL FLUSH']],
    ['A', ['9', '8', '9', 'GLUG']],
    ['B', ['6', '7', '5', 'GLUG']],
    ['C', ['2', '3', '1', 'BLOCKED']],
  ] as const) {
    const { joint, stage, extras, cues } = panel(t, rank);
    extras.update(0.9);
    const boards = ['red', 'queen', 'general', 'toilet'].map((name) => {
      const label = joint(name).getChildByLabel('score', true);
      if (!label || !('text' in label) || typeof label.text !== 'string')
        throw new Error('No card for ' + name);
      return { label, text: label.text };
    });
    assert.deepEqual(
      boards.map((b) => b.text.replace('\n', ' ')),
      expected,
    );
    for (const layout of [
      standsLayout(320, 568),
      standsLayout(568, 320),
      standsLayout(1280, 720),
    ]) {
      stage.layout = layout;
      extras.update(0);
      const places = boards.map(
        ({ label }) => label.toGlobal({ x: 0, y: 0 }).x,
      );
      assert.ok((places[0] ?? 0) > -layout.span + 30);
      assert.ok((places[3] ?? 0) < layout.span - 30);
      assert.ok((places[1] ?? 0) < -100);
      assert.ok((places[2] ?? 0) > 100);
      assert.deepEqual(
        places,
        [...places].sort((a, b) => a - b),
      );
      for (const { label } of boards)
        assert.ok(
          label.toGlobal({ x: 1, y: 0 }).x > label.toGlobal({ x: 0, y: 0 }).x,
        );
    }
    assert.deepEqual(cues, ['judges', 'gavel']);
  }
});

void test('the red judge strikes the sounding block and the wig bounces independently of the head', (t) => {
  const { joint, extras } = panel(t, 'S');
  extras.update(0.27);
  const gavel = joint('gavel');
  const wig = joint('white wig');
  const wind = gavel.rotation;
  extras.update(0.14);
  assert.ok(gavel.rotation < wind - 1);
  // Sheet pixels (56,18) and (71,33) sit on the striking face and the block's top edge.
  const mallet = gavel.toGlobal({ x: -26.08, y: -102.96 });
  const landing = joint('block').toGlobal({ x: -1, y: -39 });
  assert.ok(Math.hypot(mallet.x - landing.x, mallet.y - landing.y) < 1);
  const initial = wig.y;
  extras.update(0.15);
  assert.ok(wig.y < initial - 10);
  extras.update(0.29);
  assert.ok(Math.abs(wig.y - initial) < 6);
});

void test('the queen blows a kiss for high scores and the general pulls the flush before the royal projectile lands', (t) => {
  const { joint, extras } = panel(t, 'S');
  const blocked = panel(t, 'C');
  extras.update(0.89);
  blocked.extras.update(0.89);
  assert.equal(joint('heart').visible, true);
  assert.equal(blocked.joint('heart').visible, false);
  const lid = joint('seat');
  const lever = joint('lever');
  const projectile = joint('meringue');
  assert.equal(projectile.visible, false);
  const start = lever.rotation;
  extras.update(0.19);
  assert.ok(Math.abs(lever.rotation - start) > 0.3);
  const hand = joint('glove').toGlobal({ x: -26.64, y: -60.08 });
  const handle = lever.toGlobal({ x: 31, y: 6 });
  assert.ok(Math.hypot(hand.x - handle.x, hand.y - handle.y) < 0.1);
  extras.update(0.14);
  assert.equal(projectile.visible, true);
  const air = projectile.toGlobal({ x: 0, y: 0 });
  const hinge = lid.rotation;
  extras.update(0.38);
  const landed = projectile.toGlobal({ x: 0, y: 0 });
  assert.ok(landed.y > air.y + 10);
  assert.ok(landed.x < air.x - 25);
  assert.ok(Math.abs(lid.rotation - hinge) > 0.2);
});

void test('drawing the verdict in one hitch or sixty steps gives the same final pose and frees each prop at exit', (t) => {
  const fast = panel(t, 'S');
  const slow = panel(t, 'S');
  fast.extras.update(1.5);
  for (let i = 0; i < 60; i++) slow.extras.update(0.025);
  for (const name of [
    'gavel',
    'fan',
    'glove',
    'lilac wig',
    'meringue',
    'seat',
  ]) {
    const a = fast.joint(name);
    const b = slow.joint(name);
    assert.ok(Math.abs(a.rotation - b.rotation) < 0.00001, name);
    assert.ok(
      Math.abs(a.toGlobal({ x: 0, y: 0 }).x - b.toGlobal({ x: 0, y: 0 }).x) <
        0.00001,
      name,
    );
  }
  assert.deepEqual(fast.cues, ['judges', 'gavel', 'flush']);
  assert.deepEqual(slow.cues, fast.cues);
  const label = fast.joint('score');
  const wig = slow.joint('amber wig');
  fast.extras.update(0.69);
  slow.extras.clear();
  assert.equal(fast.layer.children.length, 0);
  assert.equal(slow.layer.children.length, 0);
  assert.deepEqual([label.destroyed, wig.destroyed], [true, true]);
});

void test('a perfect finish sends all 66 prizes behind the pony and keeps the four scorecards on top of late wreckage', (t) => {
  const { show, layer, back, joint } = panel(t, 'S');
  lootFountain(show, 100, -90);
  junkShower(show);
  assert.equal(back.children.length, 26);
  assert.equal(show.stage.world.getChildIndex(layer), 40);
  assert.equal(layer.children.length, 1);
  const late = new Litter().view;
  show.extras.update(0.95);
  show.machinery.update(0.95);
  // A splash can arrive after Acts.update, just before Pixi sorts the layer to draw.
  show.extras.play(1.8, late, () => {});
  assert.equal(layer.sortableChildren, true);
  layer.sortChildren();
  assert.equal(layer.children.at(-1), joint('bench'));
  assert.equal(layer.children[0], late);
  assert.equal(back.children.length, 26);
  assert.equal(show.stage.world.getChildIndex(layer), 40);
  assert.equal(
    back.children.some((drop) => drop.y < -90),
    true,
  );
  show.extras.update(2.4);
  show.machinery.update(2.4);
  assert.equal(back.children.length, 0);
  assert.equal(show.stage.world.getChildIndex(layer), 0);
});

void test('the panel calls its max share on a 320px phone and the purse banks the points and doubled coins once', (t) => {
  letteringCanvas(t);
  const { show, stage } = panel(t, 'S');
  const { purse } = show.hud;
  const s = createFury({ seed: 11, perks: ['magnet'] });
  s.stop = 59;
  s.phase = 'clear';
  s.tally.hits = 20;
  s.tally.perfects = 20;
  s.tally.tricks = 4;
  s.tally.score = 64000;
  s.tally.coins = 517;
  gradeLevel(s);
  for (const event of s.events) {
    if (event.type === 'coins') directCombat(show, s, event);
    if (event.type === 'rank') directShow(show, s, event);
  }
  assert.deepEqual([purse.score(s), purse.balance(s)], [64000, 517]);
  s.time = 0.8;
  purse.present(s, stage.layout);
  assert.deepEqual(
    posterLines(purse.children).map((c) => c.text),
    ['K.O.  +260,000', '+346'],
  );
  s.time = 0.9;
  assert.deepEqual([purse.score(s), purse.balance(s)], [324000, 863]);
  for (const layout of [
    stage.layout,
    standsLayout(568, 320),
    standsLayout(1280, 720),
  ]) {
    show.banner.update(s, layout, 0.1);
    const lines = posterLines(show.banner.view.children);
    assert.deepEqual(
      lines.map((c) => c.text.replaceAll('\n', ' ')),
      ['RANK S +260K', 'DISGUSTING. DO IT AGAIN. • 346 COINS'],
    );
    for (const line of lines) {
      assert.ok(line.width <= layout.sky.right - layout.sky.left + 0.01);
    }
  }
});
