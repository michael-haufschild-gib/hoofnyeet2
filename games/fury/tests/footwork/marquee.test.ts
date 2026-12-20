import assert from 'node:assert/strict';
import test from 'node:test';
import { FOOTWORK_BILL } from '../../src/content/footwork';
import { FOOTWORK } from '../../src/sim/footwork';
import { Banner } from '../../src/view/banner';
import type { Show } from '../../src/view/show';
import { directShow } from '../../src/view/showrunner';
import { stageSpecial } from '../../src/view/specials/special-show';
import { redeemSpecial } from '../../src/sim/combat/charge';
import { directCombat } from '../../src/view/director';
import {
  expireSpecial,
  fireSpecial,
  GUARD_TICKS,
  specialEndTick,
} from '../../src/sim/combat/special';
import { STEP } from '../../src/sim/tuning';
import { announcerStage } from '../support/announcer';
import { chargedWave, marchingSheep, playButtons } from '../combat/entrants';
import { standsLayout } from '../controls/stand-fixture';
import { letteringCanvas, posterLines } from '../support/lettering';

void test('every command gives its name the first beat then keeps its joke clear of the rising cast', (t) => {
  letteringCanvas(t);
  const state = chargedWave();
  const banner = new Banner();
  t.after(() => banner.view.destroy({ children: true }));
  const show = { banner, arena: { crowd: { rave() {} } } } as unknown as Show;
  const words = () => posterLines(banner.view.children);
  const line = (i: number) => {
    const word = words()[i];
    if (!word) throw new Error('Missing bill line ' + i);
    return word;
  };
  for (const [width, height] of [
    [320, 480],
    [320, 568],
    [390, 844],
    [568, 320],
    [844, 390],
    [1280, 720],
  ] as const) {
    const layout = standsLayout(width, height);
    const { board, sky } = layout;
    const roof = board.split ? board.top : board.bottom;
    for (const { code, side } of FOOTWORK) {
      const footwork = { code, side };
      const act = FOOTWORK_BILL[code];
      stageSpecial(show, state, {
        type: 'special',
        id: 'copter',
        stage: 'fire',
        footwork,
      });
      banner.update(state, layout, 0.22);
      const title = line(0);
      assert.equal(title.text.replaceAll('\n', ' '), act.name.toUpperCase());
      assert.equal(title.alpha, 1);
      const joke = line(1);
      const original = joke.y;
      const size = joke.height;
      banner.update(state, layout, 0.61);
      assert.equal(title.alpha, 0);
      assert.equal(joke.alpha, 1);
      assert.equal(joke.text.replaceAll('\n', ' '), act.payoff.toUpperCase());
      assert.equal(joke.height, size);
      const extent = joke.getBounds();
      assert.ok(joke.y < original && extent.top >= roof, code);
      assert.ok(extent.bottom <= roof + size + 5 * layout.ui, code);
      assert.ok(
        extent.left >= sky.left - 0.01 && extent.right <= sky.right + 0.01,
        code,
      );
      assert.equal(banner.room(state), 'below');
      banner.update(state, layout, 0.56);
      assert.equal(banner.speaking, false);
    }
  }
});

void test('the regular special keeps both lines while the blades spin on the same phone', (t) => {
  letteringCanvas(t);
  const banner = new Banner();
  t.after(() => banner.view.destroy({ children: true }));
  const state = chargedWave();
  const layout = standsLayout(320, 568);
  banner.show({
    title: 'MEAT COPTER',
    sub: 'MINCED!',
    move: 'special',
    span: 1.15,
  });
  banner.update(state, layout, 0.89);
  const lines = posterLines(banner.view.children);
  assert.deepEqual(
    lines.map((line) => [line.text, line.alpha]),
    [
      ['MEAT COPTER', 1],
      ['MINCED!', 1],
    ],
  );
});

void test('the gunner collects the points on the target side of either volley while his sunglasses stay in view', () => {
  const state = chargedWave();
  const layout = standsLayout(320, 568);
  const calls: [string, number][] = [];
  const show = {
    stage: { layout },
    popups: {
      show(label: string, x: number) {
        calls.push([label, Math.sign(x - layout.cx)]);
      },
    },
  } as unknown as Show;
  for (const side of [-1, 1] as const) {
    const footwork = { code: 'LLXRR.RX', side } as const;
    state.meter.special = {
      id: 'copter',
      caught: [],
      atHit: 20,
      startTick: 100,
      footwork,
    };
    for (const tick of [54, 86, 159, 191]) {
      state.step = 100 + tick;
      directShow(show, state, { type: 'footwork', ...footwork, points: 62500 });
    }
    directShow(show, state, { type: 'footwork', ...footwork, points: 0 });
  }
  assert.deepEqual(
    calls,
    [-1, -1, 1, 1, 1, 1, -1, -1].map((side) => ['+62500', side]),
  );
});

void test('a resumed overtime card waits for the command punchline and its exit before filling the sky', (t) => {
  letteringCanvas(t);
  const s = chargedWave();
  s.stop = 160;
  const layout = standsLayout(320, 568);
  const banner = new Banner();
  t.after(() => banner.view.destroy({ children: true }));
  const { show } = announcerStage();
  show.banner = banner;
  const footwork = { code: 'LRXRR.RX', side: 1 } as const;
  marchingSheep(s, 13, 1);
  fireSpecial(s, 20, footwork);
  const fired = s.events.find(
    (e) => e.type === 'special' && e.stage === 'fire',
  );
  if (fired?.type !== 'special') assert.fail('Missing Factory Reset');
  banner.queue({ title: 'OVERTIME', span: 1.5 });
  stageSpecial(show, s, fired);
  banner.update(s, layout, 0.2);
  assert.equal(posterLines(banner.view.children)[0]?.text, 'FACTORY RESET');
  banner.update(s, layout, 1.2);
  assert.equal(banner.speaking, false);
  const special = s.meter.special;
  if (!special) assert.fail('Missing command');
  redeemSpecial(s, special.atHit);
  s.step = specialEndTick(special);
  expireSpecial(s);
  assert.equal(s.meter.guard?.footwork?.code, footwork.code);
  banner.update(s, layout, 0.63);
  assert.equal(banner.speaking, false);
  s.step += GUARD_TICKS;
  expireSpecial(s);
  assert.equal(s.meter.guard?.performed, true);
  banner.update(s, layout, STEP);
  assert.equal(posterLines(banner.view.children)[0]?.text, 'OVERTIME');
  assert.equal(banner.speaking, true);
});

void test('a volunteer taking the extra point replaces the stale bill while an ordinary wound keeps it', (t) => {
  letteringCanvas(t);
  const layout = standsLayout(568, 320);
  for (const saved of [false, true]) {
    const { show, cues } = announcerStage();
    const banner = (show.banner = new Banner());
    t.after(() => banner.view.destroy({ children: true }));
    const s = chargedWave();
    s.stop = 104;
    s.tally.recent = saved ? ['LLRR.LL'] : [];
    const e = marchingSheep(s, 0.25, -1);
    e.hard = true;
    e.size = 1.4;
    e.v = 450;
    banner.show({ title: 'MADNESS ×9' });
    while (s.step < 61) playButtons(s);
    const hurt = playButtons(s).find((ev) => ev.type === 'hurt');
    if (!hurt) assert.fail('Missing contact');
    directCombat(show, s, hurt);
    banner.update(s, layout, 0.24);
    const lines = posterLines(banner.view.children).map((line) =>
      line.text.replaceAll('\n', ' '),
    );
    assert.equal(lines[0], saved ? 'FAN SAVE!' : 'MADNESS ×9');
    if (saved) assert.equal(lines[1], 'HALF THE HIT. WELL DONE.');
    assert.deepEqual(cues, ['hurt', 'hurt-bleat']);
  }
});
