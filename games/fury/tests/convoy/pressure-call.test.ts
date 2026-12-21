import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { chainTitle } from '../../src/content/quips';
import { SPECIALS } from '../../src/content/specials';
import { venueAt } from '../../src/sim/content/venues';
import { applyFury } from '../../src/sim/def';
import { TRICKS } from '../../src/sim/gear/tricks';
import { STEP } from '../../src/sim/tuning';
import { Banner } from '../../src/view/banner';
import { venuePainting } from '../../src/view/players/program';
import { Painting } from '../../src/view/scenery/painting';
import type { Show } from '../../src/view/show';
import { directShow } from '../../src/view/showrunner';
import { bossBout } from '../combat/late-cast';
import { standsLayout } from '../controls/stand-fixture';
import { pieceOfShowground } from '../scenery/box-seat';
import { hangPainting } from '../scenery/workshop';
import { perfectBot, stepOnce } from '../support/fury-bot';
import { letteringCanvas, posterLines } from '../support/lettering';
import { theatre } from '../support/theatre';
import { pressStage } from './press-stage';

function boards(t: TestContext, stop = 39, seed = 11) {
  letteringCanvas(t);
  const banner = new Banner();
  const { s } = bossBout(stop, seed);
  const show = { banner, cues: { play() {} } } as unknown as Show;
  t.after(() => banner.view.destroy({ children: true }));
  const read = (dt: number, landscape = false) => {
    const layout = landscape ? standsLayout(568, 320) : standsLayout(320, 568);
    banner.update(s, layout, dt);
    return posterLines(banner.view.children)
      .filter((line) => line.alpha > 0.1)
      .map((line) => line.text.replaceAll('\n', ' '));
  };
  const spill = () => directShow(show, s, { type: 'rampart', stage: 'spill' });
  const auto = () =>
    banner.show({ title: 'WOODCHIPPER', move: 'auto', span: 1.5 });
  const earned = () =>
    banner.show({
      move: 'command',
      title: 'BENCH PRESS',
      sub: 'FEEL THE BURN',
      span: 1.36,
    });
  return { banner, read, spill, auto, earned, s };
}

function flyover(t: TestContext, seed: number, stop = 119) {
  const stage = boards(t, stop, seed);
  const { s, banner } = stage;
  const to = (tick: number) => {
    const start = s.step;
    while (s.step < tick) {
      perfectBot(s, (button) => applyFury(s, button));
      stepOnce(s);
    }
    return (s.step - start) * STEP;
  };
  to(390);
  const cry = (chain = 2) =>
    banner.show({
      title: chainTitle(chain, 'drive'),
      span: 0.9,
      minor: 'streak',
    });
  return { ...stage, to, cry };
}

function checkCrossing(t: TestContext, seed: number) {
  const { banner, read, s, to, cry } = flyover(t, seed);
  cry();
  assert.deepEqual(read(to(409)), ['DOUBLE YEET']);
  read(to(410), true);
  const boss = s.enemies.find((e) => e.kind === 'boss');
  const takeoff = boss?.side;
  assert.equal(boss?.path.type, 'arc');
  read(to(415), true);
  const word = posterLines(banner.view.children)[0];
  if (!word) assert.fail('Expected a short fade');
  assert.ok(word.alpha > 0 && word.alpha < 1);
  const faded = word.alpha;
  read(0);
  assert.equal(word.alpha, faded);
  assert.deepEqual(read(to(422)), []);
  for (const tick of [426, 444, 445, 469]) {
    const dt = to(tick);
    cry(tick === 469 ? 5 : 2);
    assert.deepEqual(read(dt, tick % 2 === 0), []);
    assert.equal(banner.room(s), 'wings');
  }
  assert.deepEqual(read(to(479)), []);
  assert.equal(banner.room(s), 'boss');
  cry(3);
  assert.deepEqual(read(to(480)), ['TRIPLE YEET']);
  return [takeoff, boss?.side];
}

void test('old doubles fade and new kills stay out of the way when Blue crosses from the left', (t) => {
  assert.deepEqual(checkCrossing(t, 1), [-1, 1]);
});

void test('old doubles fade and new kills stay out of the way when Blue crosses from the right', (t) => {
  assert.deepEqual(checkCrossing(t, 2), [1, -1]);
});

void test('a trick over the flying boss names the blow immediately while the joke clears the face and returns on landing', (t) => {
  const { banner, read, to } = flyover(t, 1);
  const { name, cry } = TRICKS.jackhammer;
  to(439);
  banner.show({ title: name, sub: cry, move: 'trick', minor: true });
  assert.deepEqual(read(to(440)), [name]);
  const word = posterLines(banner.view.children)[0];
  if (!word) assert.fail(name);
  const { width, bottom } = word.getBounds();
  assert.ok(bottom < 118 && width > 95);
  assert.deepEqual(read(to(445)), [name]);
  assert.ok(Math.abs(word.getBounds().width - width) < 0.001);
  assert.deepEqual(read(0, true), [name]);
  assert.ok(word.getBounds().bottom < 58 && word.getBounds().height > 16);
  assert.deepEqual(read(to(479)), [name, cry]);
});

void test('a paid performance still gets its live announcement at the crest', (t) => {
  const { read, to, earned } = flyover(t, 2);
  to(435);
  earned();
  assert.deepEqual(read(to(445), true), ['BENCH PRESS', 'FEEL THE BURN']);
});

void test('the Mothership crossing clears an old triple but keeps the live SPECIAL over a new double', (t) => {
  const { banner, read, to, cry } = flyover(t, 11, 4);
  to(638);
  cry(3);
  assert.deepEqual(read(to(656)), ['TRIPLE YEET']);
  assert.deepEqual(read(to(670)), []);
  const { name, cry: punchline } = SPECIALS.copter;
  banner.show({ title: name, move: 'special', sub: punchline });
  cry();
  assert.deepEqual(read(to(699), true), [name, punchline]);
});

void test('an urgent counter still gets its live announcement at the crest', (t) => {
  const right = flyover(t, 1);
  right.to(432);
  right.spill();
  assert.deepEqual(right.read(right.to(444)), ['INCOMING!']);
});

void test('Cheese Moon keeps the chain readable beside a full milk orbit in portrait and short landscape', async (t) => {
  const { s, banner } = boards(t, 4);
  s.phase = 'wave';
  const art = theatre(t, 1536, 1024);
  await art.prepareCommon();
  await art.prepareStop(s.route, s.stop);
  const venue = venueAt(s.route, s.stop);
  const paper = new Painting(art.get(venuePainting(venue)), art, venue, 0);
  const fit = hangPainting(t, paper);
  const pilot = pieceOfShowground(paper.view, 'punctured helmet');
  paper.place(0, 0, 3);
  paper.strike(-1);
  for (const [width, height] of [
    [320, 568],
    [568, 320],
    [390, 844],
    [320, 480],
  ] as const) {
    const layout = fit(width, height);
    for (let tick = 0; tick < 300; tick += 3) {
      paper.place(0, tick * STEP, 3);
      const title = chainTitle(2 + Math.floor(tick / 75), 'drive');
      if (tick % 75 === 0) banner.show({ title, minor: 'streak', span: 0.9 });
      banner.update(s, layout, 3 * STEP);
      const word = posterLines(banner.view.children)[0];
      if (!word) assert.fail('No call for ' + title);
      const b = word.getBounds();
      const { sky, board, cx } = layout;
      assert.equal(word.text, title);
      assert.ok(b.height > 10 && b.minX >= sky.left - 1);
      assert.ok(b.maxX < cx - 17, title + ' at ' + width);
      assert.ok(b.minY >= (board.split ? board.top : board.bottom));
      assert.ok(
        b.maxY <= (board.split ? board.top : board.bottom) + 32 * layout.ui,
      );
      const { x, y } = pilot.getGlobalPosition();
      const rim = pilot.toGlobal({ x: 144, y: 72 });
      const distance = Math.hypot(
        Math.max(0, x - b.maxX),
        Math.max(0, y - b.maxY),
      );
      assert.ok(
        distance > Math.hypot(rim.x - x, rim.y - y),
        title + ' at tick ' + tick,
      );
    }
  }
});

void test('spilled panels announce the counter over AUTO in either order and release it before the next pitch', (t) => {
  const { read, spill, auto } = boards(t);
  for (const first of [true, false]) {
    if (first) auto();
    spill();
    if (!first) auto();
    assert.equal(read(0.1)[0], 'INCOMING!');
    auto();
    assert.equal(read(0.4, true)[0], 'INCOMING!');
    assert.deepEqual(read(0.45), []);
    auto();
    assert.deepEqual(read(0.16), ['WOODCHIPPER']);
  }
});

void test('the first squeeze lets a command finish its punchline then calls for both heels before contact', (t) => {
  const { banner, read, earned, auto, s } = boards(t);
  const stage = pressStage(t);
  const cue = stage.cards[0];
  if (!cue) assert.fail('missing press call');
  s.duel = stage.s.duel;
  earned();
  assert.deepEqual(read(0.26), ['BENCH PRESS', 'FEEL THE BURN']);
  banner.show(cue);
  assert.deepEqual(read(0.31), ['BENCH PRESS', 'FEEL THE BURN']);
  auto();
  read(0.28, true);
  auto();
  assert.deepEqual(read(0.11, true), ['MEAT PRESS!', 'KICK BOTH SIDES']);
});

void test('a second performance still takes the stage and a deferred warning cannot cross the knockout', (t) => {
  const { banner, read, earned, spill, s } = boards(t);
  spill();
  earned();
  assert.deepEqual(read(0.12), ['BENCH PRESS', 'FEEL THE BURN']);
  spill();
  s.phase = 'clear';
  assert.deepEqual(read(1.6), []);
  banner.show({ title: 'NEXT', span: 0.5 });
  assert.deepEqual(read(0.25), ['NEXT']);
  assert.deepEqual(read(0.4), []);
});

void test('a full command landing on the very first squeeze leads with the joke and hands back the warning', (t) => {
  const { banner, earned, read } = boards(t);
  const cue = pressStage(t, 52).cards[0];
  if (!cue) assert.fail('no second press');
  banner.show(cue);
  assert.deepEqual(read(1 / 120), []);
  earned();
  assert.deepEqual(read(0.12), ['BENCH PRESS', 'FEEL THE BURN']);
  assert.deepEqual(read(0.51), ['BENCH PRESS', 'FEEL THE BURN']);
  read(0.25);
  assert.deepEqual(read(0.16), ['MEAT PRESS!', 'KICK BOTH SIDES']);
});

void test('a trick during a double bill leaves every word in the short boss rail large enough to read', (t) => {
  const { banner, s } = boards(t);
  const layout = standsLayout(568, 320);
  const { ring } = layout.sky;
  const wide = standsLayout(1280, 720);
  for (const id of ['nado', 'jackhammer', 'scissor', 'riverdance'] as const) {
    const { name, cry } = TRICKS[id];
    banner.show({
      title: name,
      sub: cry,
      move: 'trick',
      minor: id !== 'riverdance',
    });
    for (const dt of [1 / 120, 0.1, 0.11]) {
      banner.update(s, layout, dt);
      const [title, sub] = posterLines(banner.view.children);
      if (!title || !sub) assert.fail(name);
      assert.equal(title.text.replaceAll('\n', ' '), name);
      assert.equal(sub.text.replaceAll('\n', ' '), cry);
      const top = title.getBounds();
      const bottom = sub.getBounds();
      assert.ok(top.top >= ring.top && bottom.bottom <= ring.bottom, name);
      assert.ok(top.bottom <= bottom.top, name);
      assert.ok(top.height >= 12, name);
      assert.ok(bottom.height / sub.text.split('\n').length >= 10, cry);
    }
    banner.update(s, wide, 0);
    assert.equal(posterLines(banner.view.children)[1]?.text, cry);
  }
});
