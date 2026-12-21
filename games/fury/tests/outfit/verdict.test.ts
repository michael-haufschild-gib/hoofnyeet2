import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { KNOCKOUT_CUES } from '../../src/content/finish';
import { slay } from '../../src/sim/combat/slay';
import { PERKS } from '../../src/sim/gear/perks';
import { createFury } from '../../src/sim/sim';
import { Banner } from '../../src/view/banner';
import { headlineArea } from '../../src/view/controls/headline';
import { Loadout } from '../../src/view/gear/loadout';
import { FarmDeed } from '../../src/view/headliners/deed';
import { epitaph } from '../../src/view/headliners/epitaph';
import { WingedShoe } from '../../src/view/headliners/winged-shoe';
import { Hud } from '../../src/view/hud';
import { SHOE_SHEET } from '../../src/view/pictures';
import { headlinerPath } from '../../src/view/players/program';
import { fitLayout } from '../../src/view/stage';
import { bossBout } from '../combat/late-cast';
import { letteringCanvas, posterLines } from '../support/lettering';
import { theatre } from '../support/theatre';

async function doubleShow(t: TestContext) {
  letteringCanvas(t);
  const art = theatre(t);
  await art.load('/arcade/cast/curtain-call.webp');
  const s = createFury({ seed: 11 });
  s.stop = 38;
  s.phase = 'clear';
  s.perks = PERKS.slice(0, 36).map((entry) => entry.id);
  const gear = new Loadout(art);
  const banner = new Banner();
  t.after(() => {
    gear.view.destroy({ children: true });
    banner.view.destroy({ children: true });
  });
  const sub = epitaph('popcorn', 'blender');
  const start = () =>
    banner.show({ title: 'YEETED!', sub, ink: art.handbill('verdict') });
  const draw = (
    width: number,
    left = 0,
    right = left,
    top = 0,
    height = 320,
  ) => {
    const safe = { left, right, top, bottom: left || right ? 21 : 0 };
    const layout = fitLayout({ width, height, dpr: 2, safe });
    gear.update(s, layout, 0);
    const count = posterLines(gear.view.children)[0];
    if (!count) throw new Error('Missing perk count');
    return { layout, count };
  };
  return { s, art, gear, banner, start, draw, sub };
}

void test('a full gear row leaves the L39 double bill a gutter even with the last machine airborne', async (t) => {
  const { s, gear, banner, start, draw } = await doubleShow(t);
  start();
  for (const [w, cut] of [
    [568, 0],
    [568, 44],
    [480, 0],
    [568, 59],
    [568, 0],
  ] as const) {
    const { layout, count } = draw(w, cut);
    const icons = gear.view.children.filter(
      (item) => item.visible && item !== count,
    );
    const last = s.perks.at(-icons.length);
    if (!last) throw new Error('Missing last icon');
    gear.pop(last);
    gear.update(s, layout, 0);
    banner.update(s, layout, banner.speaking ? 0 : KNOCKOUT_CUES.verdict + 0.2);
    const bounds = count.getBounds();
    assert.equal(count.text, w === 568 && !cut ? '+30' : '+31');
    assert.ok(
      layout.sky.left - bounds.maxX >= 7.9,
      'count at ' + w + '/' + cut,
    );
    assert.ok(icons.every((icon) => icon.getBounds().maxX < bounds.minX - 1));
    assert.ok(icons.some((icon) => icon.width > 24));
    assert.equal(banner.view.getChildByLabel('yeeted')?.visible, true);
  }
});

// Ringside uses a 1.09-em line and one 0.205-em outline per block. Check the
// size of the letters, since a tall rectangle can still contain two tiny rows.
function letterSize(label: { height: number; text: string }) {
  return label.height / (1.09 * label.text.split('\n').length + 0.205);
}

const ranks = {
  title: 'RANK S +260K',
  sub: 'DISGUSTING. DO IT AGAIN. • 173 COINS',
};

async function centenaryScore(t: TestContext) {
  const show = await doubleShow(t);
  const { art, s, draw } = show;
  await art.prepareCommon();
  const hud = new Hud(art);
  const shoe = new WingedShoe(art);
  t.after(() => {
    shoe.destroy({ children: true });
    hud.view.destroy({ children: true });
  });
  const { layout } = draw(480, 44);
  s.stop = 99;
  s.phase = 'boss';
  s.tally.combo = 41;
  s.tally.score = 453970;
  s.tally.coins = 1113;
  hud.update(s, layout, 1);
  const labels = posterLines(hud.view.children);
  const score = labels.find((line) => line.text === '453,970');
  const combo = labels.find((line) => line.text === '41×');
  if (!score || !combo) throw new Error('Missing scoreboard');
  const { scoreX, comboX } = layout.board;
  assert.deepEqual([score.x, combo.x], [scoreX, comboX]);
  s.phase = 'clear';
  s.since = s.time;
  s.tally.score += 345120;
  s.tally.coins += 206;
  hud.purse.add({ type: 'coins', n: 206, x: 0, y: 0 });
  hud.purse.add({
    type: 'rank',
    grade: 'S',
    points: 345120,
    coins: 206,
    hat: null,
  });
  return { ...show, hud, shoe, score, combo, layout };
}

void test('the 41× centenary knockout clears the rising coronet before either counter changes and through rotation', async (t) => {
  const { hud, shoe, s, layout, draw, score, combo } = await centenaryScore(t);
  const crown = shoe.getChildByLabel('crown', true);
  if (!crown) throw new Error('Missing coronet');
  for (const fit of [
    layout,
    draw(568, 59).layout,
    draw(480, 44, 44, 0, 360).layout,
    draw(320, 0, 0, 0, 568).layout,
    draw(480, 59, 59, 20).layout,
    layout,
  ]) {
    hud.update(s, fit, 0);
    assert.deepEqual([score.text, combo.text], ['453,970', '41×']);
    const { split, scoreX, comboX } = fit.board;
    if (split) assert.deepEqual([score.x, combo.x], [scoreX, comboX]);
    for (const tick of [36, 67, 69]) {
      const y = fit.ground - 148 * fit.zoom;
      shoe.pose(tick / 120, fit, fit.cx, y, 99, fit.portrait ? 1 : 0);
      const crest = crown.getBounds();
      for (const counter of [combo, score]) {
        const label = counter.getBounds();
        const gap = Math.max(
          label.minX - crest.maxX,
          crest.minX - label.maxX,
          crest.minY - label.maxY,
          label.minY - crest.maxY,
        );
        assert.ok(gap > 0, counter.text + ' at ' + fit.width + '/' + tick);
      }
    }
  }
  s.phase = 'travel';
  hud.update(s, layout, 0);
  assert.equal(score.x, layout.board.scoreX);
  assert.equal(combo.x, layout.board.comboX);
});

void test('the banked centenary score leaves the grade and full receipt visible on the notched 480px rail', async (t) => {
  const { hud, s, layout, banner, score, combo } = await centenaryScore(t);
  s.time = s.since + KNOCKOUT_CUES.rank;
  hud.update(s, layout, 1);
  assert.equal(score.text, '799,090');
  assert.equal(hud.purse.visible, true);
  const { board } = layout;
  assert.ok(combo.getBounds().minX > board.left + board.head);
  assert.ok(combo.getBounds().maxX <= board.left + board.flank);
  assert.ok(score.getBounds().maxX <= board.right + 0.01);
  banner.show(ranks);
  banner.update(s, layout, 1 / 120);
  const [grade, words] = posterLines(banner.view.children);
  if (!grade || !words) throw new Error('Missing receipt');
  assert.equal(words.text, ranks.sub);
  assert.ok(score.getBounds().minX > grade.getBounds().maxX + 2);
  assert.ok(score.getBounds().maxY < words.getBounds().minY);
});

void test('the L100 story caption clears the real deed, hammer and seal on a shallow rotation', async (t) => {
  const { art, gear, banner, draw } = await doubleShow(t);
  await art.load(headlinerPath('postmaster'));
  await art.load(SHOE_SHEET);
  const { s, host } = bossBout(99);
  slay(s, host, 'kick', 'perfect');
  const event = s.events.find((e) => e.type === 'kill');
  if (!event) throw new Error('Missing Postmaster');
  const deed = FarmDeed.issue(art, gear.view, s, event);
  if (!deed) throw new Error('Missing deed');
  s.phase = 'clear';
  banner.deed = banner.view.addChildAt(deed, 0);
  const sub = 'YOU OWN THE SUN';
  banner.show({ title: 'YEETED!', sub, ink: art.handbill('verdict') });
  let dt = KNOCKOUT_CUES.verdict;
  for (let tick = 0; tick < 80; tick++) {
    const { layout } = draw(480, tick % 2 ? 59 : 44);
    banner.update(s, layout, dt);
    dt = 1 / 120;
    const [words] = posterLines(banner.view.children);
    if (!words) throw new Error('Missing ownership line');
    assert.equal(words.text, sub);
    assert.ok(words.getBounds().minX > deed.getBounds().maxX);
    assert.ok(words.getBounds().maxX <= layout.sky.right);
    assert.ok(letterSize(words) >= 12);
  }
});

void test('the plated L39 knockout gives the entire joke a readable line across the notched split, upright phone and desktop', async (t) => {
  const { s, banner, draw, start, sub } = await doubleShow(t);
  start();
  let dt = KNOCKOUT_CUES.verdict + 0.2;
  for (const [w, h, cut, em] of [
    [568, 320, 59, 12],
    [480, 320, 44, 12],
    [568, 320, 44, 12],
    [568, 320, 0, 13],
    [320, 568, 0, 18],
    [1366, 768, 0, 33],
    [568, 320, 59, 12],
  ] as const) {
    const { layout, count } = draw(w, cut, cut, 0, h);
    banner.update(s, layout, dt);
    dt = 0;
    const [words] = posterLines(banner.view.children);
    const stamp = banner.view.getChildByLabel('yeeted')?.getBounds();
    if (!words || !stamp) throw new Error('Missing verdict');
    assert.equal(words.text, sub);
    assert.ok(
      letterSize(words) >= em,
      w + '/' + cut + ' at ' + letterSize(words),
    );
    const ink = words.getBounds();
    assert.ok(ink.minY >= stamp.maxY);
    assert.ok(ink.minX >= layout.sky.left - 0.01);
    assert.ok(ink.maxX <= layout.sky.right + 0.01);
    assert.ok(ink.maxY < layout.sky.signTop);
    if (layout.board.split) assert.ok(ink.minX >= count.getBounds().maxX + 7.9);
  }
});

void test('the judges print the full score and coins above the post without striking the gear row on the way in', async (t) => {
  const { s, banner, draw } = await doubleShow(t);
  for (const [width, left, right, top] of [
    [480, 44, 44, 0],
    [480, 59, 59, 20],
    [480, 59, 0, 0],
    [480, 0, 59, 0],
    [480, 0, 0, 0],
    [568, 0, 0, 0],
    [568, 44, 44, 0],
    [568, 59, 59, 0],
  ] as const) {
    const { layout, count } = draw(width, left, right, top);
    banner.show(ranks);
    for (let frame = 0; frame <= 24; frame++) {
      banner.update(s, layout, 1 / 120);
      const [grade, words] = posterLines(banner.view.children);
      if (!grade || !words) throw new Error('Missing judge');
      const note = width + '/' + left + '/' + frame;
      assert.equal(grade.text, ranks.title);
      assert.equal(words.text.replaceAll('\n', ' '), ranks.sub);
      if (words.text.includes('\n'))
        assert.equal(words.text, ranks.sub.replace(' • ', '\n• '));
      assert.ok(letterSize(words) >= 11.4, note + ' at ' + letterSize(words));
      const bill = grade.getBounds();
      const ink = words.getBounds();
      assert.ok(bill.minX >= count.getBounds().maxX + 2, note);
      assert.ok(bill.maxY <= ink.minY + 0.01, note);
      assert.ok(ink.maxY < layout.sky.signTop, note);
      if (layout.board.shallow) {
        assert.ok(bill.minY > layout.board.numbersY + 17 * layout.ui, note);
        assert.ok(ink.minY > count.getBounds().maxY, note);
      } else {
        assert.ok(ink.minX >= count.getBounds().maxX + 7.9, note);
        assert.ok(ink.maxX < layout.board.weaponStart, note);
      }
    }
    for (const move of ['special', 'command'] as const) {
      const paid = { ...ranks, move };
      assert.equal(headlineArea(s, layout, false, null, paid), layout.sky);
    }
  }
});

void test('the shallow knockout borrows the empty centre above the double verdict without striking gear or score', async (t) => {
  const { s, banner, draw, start, sub } = await doubleShow(t);
  for (const [left, right, top] of [
    [44, 44, 0],
    [0, 59, 0],
    [59, 0, 0],
    [59, 59, 20],
  ] as const) {
    const { layout, count } = draw(480, left, right, top);
    assert.equal(layout.board.shallow, true);
    start();
    for (let i = 0; i <= 24; i++) {
      banner.update(s, layout, i === 0 ? KNOCKOUT_CUES.verdict : 1 / 120);
      const mark = banner.view.getChildByLabel('yeeted')?.getBounds();
      const line = posterLines(banner.view.children)[0];
      if (!mark || !line) throw new Error('Missing knockout bill');
      assert.equal(line.text, sub);
      assert.ok(line.height >= 12, 'double line height ' + line.height);
      assert.ok(line.getBounds().minY > count.getBounds().maxY);
      assert.ok(mark.minX > count.getBounds().maxX + 2);
      assert.ok(mark.minY > layout.board.numbersY + 17 * layout.ui);
    }
  }
});

void test('a single low shelf keeps the whole joke and receipt beside the knockout, between the last gear and the road sign', async (t) => {
  const { s, banner, draw, start, sub } = await doubleShow(t);
  for (const [w, h, cut, top] of [
    [320, 480, 0, 0],
    [320, 480, 0, 44],
    [480, 360, 44, 0],
    [568, 375, 59, 0],
  ] as const) {
    const { layout } = draw(w, cut, cut, top, h);
    assert.equal(layout.board.split || layout.board.shallow, false);
    for (const stamping of [true, false]) {
      if (stamping) start();
      else banner.show(ranks);
      for (let f = 0; f < 22; f++) {
        banner.update(
          s,
          layout,
          stamping && !f ? KNOCKOUT_CUES.verdict : 1 / 120,
        );
        const letters = posterLines(banner.view.children);
        const words = letters.at(-1);
        const lead = stamping
          ? banner.view.getChildByLabel('yeeted')
          : letters[0];
        if (!words || !lead) throw new Error('Missing knockout');
        assert.equal(words.text, stamping ? sub : ranks.sub);
        assert.ok(letterSize(words) >= 11.5, w + ' at ' + letterSize(words));
        const title = lead.getBounds();
        const joke = words.getBounds();
        assert.ok(title.minX >= layout.board.left);
        assert.ok(title.maxX < joke.minX);
        assert.ok(Math.min(joke.minY, title.minY) > layout.board.bottom);
        assert.ok(Math.max(joke.maxY, title.maxY) < layout.sky.signTop);
        assert.ok(joke.maxX <= layout.sky.right + 0.01);
      }
    }
  }
});
