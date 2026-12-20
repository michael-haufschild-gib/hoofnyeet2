import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { FOOTWORK } from '../../src/sim/footwork';
import { STEP } from '../../src/sim/tuning';
import { Banner } from '../../src/view/banner';
import { marchingSheep } from '../combat/entrants';
import { directCombat } from '../../src/view/director';
import { directShow } from '../../src/view/showrunner';
import { announcerStage } from '../support/announcer';
import { Popups } from '../../src/view/popups';
import { liveCommand } from '../moves/fixture';
import { knockoutScreen } from '../interval/knockout';
import { letteringCanvas, posterLines } from '../support/lettering';

async function challenge(t: TestContext) {
  letteringCanvas(t);
  const live = await liveCommand(t, { x: 70, y: -80, h: 74 });
  const { stage, show, step, part } = live;
  const figure = FOOTWORK[34];
  if (figure?.code !== 'LLXLL.RX') throw new Error('No Captcha Beef');
  const popup = new Popups(stage.labels, () => show.switchWing);
  stage.screen.addChild(stage.labels);
  const { show: arena } = announcerStage();
  arena.popups = popup;
  arena.stage = stage;
  arena.cast.callout = () => null;
  arena.cast.scatter = () => {};
  Object.assign(arena.arena, { rain: { active: false } });
  t.after(() => arena.art.dispose());
  const words = () => posterLines(stage.labels.children);
  const issue = (
    width: number,
    height: number,
    notch = 0,
    top = 0,
    bottom = 0,
  ) => {
    const view = knockoutScreen(width, height);
    view.safe.left = view.safe.right = notch;
    view.safe.top = top;
    view.safe.bottom = bottom;
    show.stop();
    stage.resize(view);
    stage.frame(0, 0);
    step(294, {
      type: 'special',
      stage: 'fire',
      id: 'orbital',
      footwork: figure,
    });
    step(530);
    const { cx, lane, zoom } = stage.layout;
    const x = cx + zoom * 110;
    directCombat(arena, live.s, { type: 'coins', n: 4, x: 110, y: 0 });
    popup.show('464 KM/H\nTICKET ISSUED', x, lane, { size: 19, span: 1.7 });
    directShow(arena, live.s, { type: 'bees', uid: 1, side: 1 });
    const at = { uid: 1, side: 1, x: 110, y: 0 } as const;
    directCombat(arena, live.s, {
      ...at,
      type: 'hit',
      kind: 'grunt',
      grade: 'perfect',
    });
    directCombat(arena, live.s, {
      ...at,
      type: 'scatter',
      cause: 'kick',
      clean: true,
      count: 3,
      points: 1570,
    });
    const clock = (at: number, duration: number) => {
      step(at);
      popup.update(duration, stage.layout, 'wave');
    };
    clock(558, 0.1);
    return { clock, plunger: part('correct') };
  };
  return { ...live, words, issue, popup, arena };
}

void test('Captcha Beef keeps a full grade and both payouts clear of the red switch from finger contact through release', async (t) => {
  const { issue, words, stage, popup } = await challenge(t);
  for (const [width, height, notch, top, bottom] of [
    [320, 480, 0, 0, 34],
    [320, 568, 0],
    [568, 320, 0],
    [568, 320, 44, 0, 21],
    [375, 667, 0],
    [390, 844, 0, 47, 34],
    [430, 932, 0, 59, 34],
    [844, 390, 47, 0, 21],
    [768, 1024, 0, 24, 20],
    [1024, 768, 0, 24, 20],
    [1366, 768, 0],
  ] as const) {
    const { clock, plunger } = issue(width, height, notch, top, bottom);
    for (let at = 558; at <= 595; at++) {
      if (at > 558) clock(at, STEP);
      const grade = words().find((c) => c.text === 'PERFECT');
      if (!grade) throw new Error('No grade');
      assert.ok(grade.getBounds().height > 13);
      assert.ok(words().some((c) => c.text === '+1570'));
      assert.ok(words().some((c) => c.text === '+4 ●'));
      const dome = plunger.toGlobal({ x: -80, y: -97 });
      const check = plunger.toGlobal({ x: 64, y: 44 });
      for (const node of words()) {
        const b = node.getBounds();
        assert.ok(b.minX >= stage.layout.cx && b.maxX <= width - notch);
        assert.ok(
          b.minY > stage.layout.board.bottom && b.maxY < stage.layout.pads.L.y,
        );
        assert.ok(
          b.maxY < dome.y - 3 ||
            b.minX > check.x ||
            b.minY > check.y ||
            b.maxX < dome.x,
          node.text +
            ' crossed the switch on ' +
            width +
            '×' +
            height +
            ' step ' +
            at,
        );
      }
    }
    popup.update(2, stage.layout, 'wave');
  }
});

void test('a late ticket and the next act leave the live grade and its opposite hoof in place until each fades', async (t) => {
  const { issue, words, popup, stage, step } = await challenge(t);
  const { clock } = issue(568, 320);
  const grade = words().find((c) => c.text === 'PERFECT');
  if (!grade) throw new Error('Missing grade');
  const x = grade.x;
  let y = grade.y;
  popup.show('GOOD', 135, 172, { grade: true });
  popup.show('BOOM', 410, 168);
  clock(565, 7 * STEP);
  assert.equal(grade.visible, true);
  assert.equal(grade.x, x);
  assert.ok(grade.y <= y);
  assert.ok(words().some((c) => c.text === 'GOOD' && c.x < stage.layout.cx));
  y = grade.y;
  step(585, { type: 'special', stage: 'fire', id: 'orbital' });
  popup.show('A NEW RECORD', 396, 141);
  popup.update(20 * STEP, stage.layout, 'wave');
  assert.equal(grade.visible, true);
  assert.equal(grade.x, x);
  assert.ok(grade.y <= y);
  const late = words().find((c) => c.text === 'A NEW RECORD');
  if (!late) assert.fail('Missing late record');
  assert.ok(late.getBounds().minX > stage.layout.cx);
  step(637);
  popup.update(2, stage.layout, 'wave');
  assert.equal(words().length, 0);
  popup.show('PERFECT', 455, 168, { grade: true });
  popup.update(0.1, stage.layout, 'wave');
  assert.equal(words()[0]?.x, 455);
});

void test('two successive hoof grades take the spare rows ahead of the bee and ticket without displacing the first grade', async (t) => {
  const { issue, words, popup } = await challenge(t);
  const { clock } = issue(568, 320);
  const grade = words().find((c) => c.text === 'PERFECT');
  if (!grade) throw new Error('Missing grade');
  const y = grade.y;
  popup.show('GOOD', 415, 173, { grade: true });
  clock(566, 8 * STEP);
  assert.deepEqual(
    words()
      .map((c) => c.text)
      .sort(),
    ['+1570', '+4 ●', 'GOOD', 'PERFECT'],
  );
  assert.ok(grade.y <= y && grade.y > y - 3);
});

void test('a rider reward after the switch leaves reclaims the empty space under the grade', async (t) => {
  const { issue, words, popup, step, stage } = await challenge(t);
  issue(320, 568);
  const grade = words().find((c) => c.text === 'PERFECT');
  if (!grade) throw new Error('Missing grade');
  const y = grade.y;
  step(637);
  popup.show('SPARED +500', 225, 171);
  popup.update(0.04, stage.layout, 'wave');
  const bonus = words().find((c) => c.text === 'SPARED +500');
  if (!bonus) throw new Error('No rider credit');
  assert.ok(grade.visible && grade.y <= y);
  assert.ok(bonus.getBounds().minY >= grade.getBounds().maxY);
});

void test('the short boss ring keeps its normal grade at the same size when the whole row already clears the switch', async (t) => {
  const { issue, popup, stage, show, words } = await challenge(t);
  issue(568, 320);
  const { layout } = stage;
  function mark() {
    popup.update(2, layout, 'wings');
    popup.show('PERFECT', 365, 178, { size: 27, grade: true });
    popup.update(0.1, layout, 'wings');
    const [grade] = words();
    if (!grade) throw new Error('Missing boss grade');
    return [grade.x, grade.y, grade.width, grade.height];
  }
  const live = mark();
  show.stop();
  assert.deepEqual(live, mark());
});

void test('a late AUTO call leaves its whole instruction and both receipts legible through the end of Captcha Beef', async (t) => {
  const { issue, words, arena, s, stage, show, step, popup } =
    await challenge(t);
  const banner = new Banner();
  arena.banner = banner;
  banner.performance = show;
  stage.screen.addChild(banner.view);
  marchingSheep(s, 8, 1);
  for (const [width, height] of [
    [320, 480],
    [320, 568],
    [390, 844],
    [568, 320],
    [844, 390],
    [768, 1024],
    [1366, 768],
  ] as const) {
    issue(width, height);
    const { layout } = stage;
    const grade = words().find((c) => c.text === 'PERFECT');
    const prize = words().find((c) => c.text === '+1570');
    if (!grade || !prize) throw new Error('Missing late grade or prize');
    const y = grade.y;
    const pay = prize.y;
    directShow(arena, s, { type: 'armed', weapon: 'nuke' });
    for (const at of [586, 595, 638]) {
      step(at);
      banner.update(s, layout, 1 / 30);
      popup.update(1 / 30, layout, banner.room(s));
      const lines = posterLines(banner.view.children);
      assert.deepEqual(
        lines.map((c) => c.text.replaceAll('\n', ' ')),
        ['NUCLEAR OPTION READY', 'KICK TOWARD AN ENEMY'],
      );
      assert.equal(prize.y, pay);
      assert.ok(grade.visible && grade.y <= y);
      for (const label of lines) {
        const b = label.getBounds();
        assert.ok(b.height >= 11);
        for (const word of words()) {
          const g = word.getBounds();
          assert.ok(
            b.minX >= g.maxX ||
              b.maxX <= g.minX ||
              b.minY >= g.maxY ||
              b.maxY <= g.minY,
          );
        }
      }
    }
    banner.update(s, layout, 2);
    popup.update(2, layout, 'wave');
  }
});
