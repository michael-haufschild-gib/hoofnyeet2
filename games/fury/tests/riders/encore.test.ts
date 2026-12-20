import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { FOOTWORK } from '../../src/sim/footwork';
import { STEP } from '../../src/sim/tuning';
import { SUPERS, type SuperId } from '../../src/sim/types/auto';
import { commandShow } from '../../src/sim/types/command';
import type { FootCode } from '../../src/sim/types/footwork';
import { Banner } from '../../src/view/banner';
import { directShow } from '../../src/view/showrunner';
import { marchingSheep } from '../combat/entrants';
import { announcerStage } from '../support/announcer';
import { knockoutScreen } from '../interval/knockout';
import { liveCommand } from '../moves/fixture';
import { letteringCanvas, posterLines } from '../support/lettering';

async function act(t: TestContext) {
  letteringCanvas(t);
  const live = await liveCommand(t, { x: 70, y: -80, h: 74 });
  const { stage, show, step, s } = live;
  const banner = new Banner();
  banner.performance = show;
  stage.screen.addChild(banner.view);
  const begin = (code: FootCode, mirror = false) => {
    show.stop();
    stage.frame(0, 0);
    const figure = FOOTWORK.find((f) => f.code === code);
    if (!figure) throw new Error('No such act');
    const { side } = figure;
    const footwork = mirror
      ? ({ code, side: side === 1 ? -1 : 1 } as const)
      : figure;
    step(1, { type: 'special', stage: 'fire', id: 'orbital', footwork });
    return commandShow(code).ticks;
  };
  const call = (id: SuperId) => {
    const weapon = SUPERS.find((w) => w.id === id);
    if (!weapon) throw new Error('Missing weapon');
    banner.show({
      title: weapon.name,
      sub: weapon.cry,
      move: 'auto',
      span: 1.5,
    });
    return [weapon.name, weapon.cry];
  };
  const paint = (ticks: number) => {
    banner.update(s, stage.layout, ticks * STEP);
    return posterLines(banner.view.children);
  };
  return { ...live, banner, begin, call, paint };
}

void test('an AUTO after the last strike clears each punchline on both sides, from the pins to the eye in the zipper', async (t) => {
  const { begin, call, paint, stage, step, part } = await act(t);
  const cases = [
    ['LRRL.RR', 'chipper', 1, 'sunny left', 8, 56],
    ['LLRLR.LRL', 'chipper', 1, 'pin 5', 8, 56],
    ['LRLRL.RR', 'chipper', 24, 'soloist', 65, 90],
    ['LRXRR.LRL', 'chipper', 1, 'upper beak', 20, 56],
    ['LRXLL.LLR', 'laser', 1, 'pig chef', 19, 50],
    ['LRXLL.RX', 'chipper', 38, 'halo', 120, 144],
    ['LRXLL.RX', 'chipper', 38, 'scream', 120, 144],
    ['LRXRR.RX', 'vortex', 53, 'last witness', 56, 96],
  ] as const;
  for (const [code, weapon, start, actor, first, end] of cases) {
    for (const mirror of [false, true]) {
      stage.resize(knockoutScreen(320, 568));
      const hit = begin(code, mirror);
      step(hit + start);
      const words = call(weapon);
      for (let d = start + 1; d <= end; d++) {
        step(hit + d);
        const lines = paint(1);
        if (d < first) continue;
        assert.deepEqual(
          lines.map((line) => line.text.replaceAll('\n', ' ')),
          words,
        );
        const figure = part(actor);
        assert.equal(figure.visible, true);
        const mark = figure.getBounds();
        for (const line of lines) {
          const b = line.getBounds();
          assert.ok(
            b.maxX < mark.minX || b.minX > mark.maxX || b.maxY < mark.minY,
            actor + ' covered at +' + d + ' by ' + line.text,
          );
        }
      }
    }
  }
});

void test('the long AUTO wording survives the phone turning mid-act and keeps its place after the actor exits', async (t) => {
  const { begin, paint, call, step, stage, show, banner, s } = await act(t);
  const last = begin('LRXRR.RX');
  step(last + 53);
  for (const [w, h, inset, top, bottom] of [
    [320, 480, 0, 0, 34],
    [320, 568, 0, 0, 0],
    [390, 844, 0, 47, 34],
    [568, 320, 44, 0, 21],
    [844, 390, 0, 0, 0],
    [768, 1024, 0, 24, 20],
    [1366, 768, 0, 0, 0],
  ] as const) {
    const screen = knockoutScreen(w, h);
    screen.safe = { left: inset, right: inset, top, bottom };
    stage.resize(screen);
    const { sky, board, pads, cx } = stage.layout;
    for (const weapon of SUPERS) {
      const words = call(weapon.id);
      const lines = paint(18);
      assert.deepEqual(
        lines.map((line) => line.text.replaceAll('\n', ' ')),
        words,
      );
      for (const word of lines) {
        const b = word.getBounds();
        assert.ok(word.height >= 11, word.text + ' too small at ' + w);
        assert.ok(b.minX >= board.left && b.maxX <= board.right);
        assert.ok(b.minY >= sky.top - 1 && b.maxY <= sky.bottom + 1);
        assert.ok(b.maxY < pads.L.y);
        if (board.split) assert.equal(word.x, (sky.left + sky.right) / 2);
        else assert.ok(b.minX > cx + 21, word.text + ' covers the eye');
      }
    }
  }
  stage.resize(knockoutScreen(320, 568));
  const words = call('vortex');
  const before = paint(30).map((c) => c.x);
  step(last + 110);
  assert.equal(show.onStage, false);
  const after = paint(27);
  assert.deepEqual(
    after.map((c) => c.x),
    before,
  );
  assert.deepEqual(
    after.map((c) => c.text.replaceAll('\n', ' ')),
    words,
  );
  assert.equal(banner.room(s), 'below');
  call('vortex');
  assert.equal(paint(15)[0]?.x, 160);
});

void test('a saved or armed AUTO keeps both lines readable through a notch and rotation without a fresh announcement', async (t) => {
  const { begin, step, banner, stage, paint, s } = await act(t);
  const { show } = announcerStage();
  show.banner = banner;
  t.after(() => show.art.dispose());
  const hit = begin('LRXLL.RX');
  step(hit + 38);
  for (const sub of ['SAVED FOR THE NEXT BASTARD', 'KICK TOWARD AN ENEMY']) {
    const title = 'NUCLEAR OPTION READY';
    if (sub === 'KICK TOWARD AN ENEMY') marchingSheep(s, 8, 1);
    directShow(show, s, { type: 'armed', weapon: 'nuke' });
    for (const [width, height, safeTop] of [
      [320, 568, 0],
      [568, 320, 0],
      [320, 480, 0],
      [320, 480, 24],
      [320, 510, 0],
      [320, 568, 0],
    ] as const) {
      const view = knockoutScreen(width, height);
      view.safe.top = safeTop;
      stage.resize(view);
      const { board, sky, cx } = stage.layout;
      const lines = paint(19);
      assert.deepEqual(
        lines.map((c) => c.text.replaceAll('\n', ' ')),
        [title, sub],
      );
      for (const c of lines) {
        const b = c.getBounds();
        assert.ok(
          c.height / c.text.split('\n').length >= 10,
          c.text + ' too small at ' + width + '×' + height,
        );
        assert.ok(b.minY >= sky.top - 1 && b.maxY <= sky.bottom + 1);
        if (board.split) assert.equal(c.x, (sky.left + sky.right) * 0.5);
        else assert.ok(b.maxX < cx);
      }
    }
  }
});

void test('a starter keeps its wide AUTO and a POWER with a high finish still grants unrelated calls their full space', async (t) => {
  const { begin, call, paint, step, banner } = await act(t);
  step(begin('LLRR.LL') + 8);
  call('chipper');
  assert.equal(paint(20)[0]?.x, 160);
  paint(200);
  step(begin('LRXLL.RX') + 20);
  banner.show({
    title: 'SWITCH TRICKS!',
    sub: 'GIVE THAT ONE A REST',
    minor: true,
  });
  const lines = paint(20);
  assert.deepEqual(
    lines.map((c) => [c.text, c.x]),
    [
      ['SWITCH TRICKS!', 160],
      ['GIVE THAT ONE A REST', 160],
    ],
  );
  banner.show({ title: 'INCOMING!', move: 'warning' });
  call('vortex');
  assert.equal(paint(20)[0]?.text, 'INCOMING!');
});
