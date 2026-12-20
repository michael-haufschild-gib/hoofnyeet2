import assert from 'node:assert/strict';
import { specialCost } from '../../src/sim/types/special';
import test, { type TestContext } from 'node:test';
import { KNOCKOUT_CUES } from '../../src/content/finish';
import { SPECIALS } from '../../src/content/specials';
import { SPECIAL_TICKS } from '../../src/sim/combat/special';
import { FuryArt } from '../../src/view/art';
import { marchingSheep, playButtons } from '../combat/entrants';
import type { ViewportInfo } from '../../../../packages/core/src/index';
import { createFury, stepFury, tapFury } from '../../src/sim/sim';
import { Banner } from '../../src/view/banner';
import { bossBout } from '../combat/late-cast';
import { letteringCanvas, posterLines } from '../support/lettering';
import { SafetySign } from '../../src/view/arena/sign';
import { airObituary } from '../../src/view/director';
import { splitCallout } from '../../src/view/popups';
import { fitLayout, hitLabelArea } from '../../src/view/stage';

function viewport(
  width: number,
  height: number,
  inset = 0,
  top = 0,
  bottom = 0,
): ViewportInfo {
  return {
    width,
    height,
    safe: { top, bottom, left: inset, right: inset },
    dpr: 2,
  };
}

const LANDSCAPE = [
  viewport(568, 320, 44, 0, 21),
  viewport(667, 375),
  viewport(844, 390),
  viewport(844, 390, 47, 0, 21),
  viewport(1024, 768, 0, 24, 20),
  viewport(1366, 768),
  viewport(1920, 1080),
];

const ALL = [
  ...LANDSCAPE,
  viewport(320, 480, 0, 0, 34),
  viewport(320, 568),
  viewport(375, 667),
  viewport(390, 844, 0, 47, 34),
  viewport(430, 932, 0, 59, 34),
  viewport(768, 1024, 0, 24, 20),
];

void test('two boss bars flank the headline even when the score and combo grow on a wide screen', () => {
  for (const v of LANDSCAPE) {
    const { board, sky } = fitLayout(v);
    assert.ok(board.scoreX + board.scoreSpace / 2 <= board.rageEnd + 0.01);
    assert.ok(board.rageEnd < sky.left);
    assert.ok(board.left + board.flank < sky.left);
    assert.ok(board.weaponStart > sky.right);
    assert.ok(board.right - board.flank > sky.right);
    assert.ok(board.comboX - board.comboSpace / 2 >= board.weaponStart - 0.01);
  }
});

void test('the opening leaves both wings free and the live boss names clear the pause button', () => {
  for (const v of LANDSCAPE) {
    const { board, sky, cx, zoom, ui, ground } = fitLayout(v);
    const { bout } = board;
    const { opening } = sky;
    const pause = v.width - Math.max(8, v.safe.right) - 44;
    assert.ok(board.scoreX + board.scoreSpace / 2 < bout.left);
    assert.ok(bout.rageEnd < bout.weaponStart);
    assert.ok(bout.beforePause < board.comboX - board.comboSpace / 2);
    assert.ok(bout.gaugeY + 13 * ui < opening.top);
    assert.ok(opening.left >= cx - 115 * zoom);
    assert.ok(opening.right <= cx + 115 * zoom);
    assert.ok(opening.right - opening.left >= 170 * ui);
    assert.ok(opening.bottom - opening.top >= 65 * ui);
    assert.ok(opening.bottom <= ground - 198 * zoom);
    assert.ok(board.left + bout.flank < opening.left);
    assert.ok(bout.right - bout.flank > opening.right);
    assert.ok(bout.right < pause);
    assert.ok(bout.statusY - 13 * ui > board.numbersY + 15 * ui);
    assert.ok(bout.statusY + 13 * ui < board.statusY);
  }
});

void test('the portrait boss bill leaves the meters in place and the first jump clear', () => {
  for (const v of ALL) {
    const { board, sky, ground, zoom, portrait } = fitLayout(v);
    if (!portrait) continue;
    assert.equal(board.bout.gaugeY, board.gaugeY);
    assert.equal(board.bout.statusY, board.statusY);
    assert.equal(board.bout.weaponStart, board.weaponStart);
    assert.ok(sky.opening.top > board.bottom);
    assert.ok(sky.bout.bottom < ground - 245 * zoom);
  }
});

void test('Assquake leaves the eyes clear at the top of the jump on phones, tablets and desktops', () => {
  for (const v of ALL) {
    const { sky, ground, zoom, ui, board } = fitLayout(v);
    assert.ok(sky.top >= v.safe.top);
    assert.ok(sky.bottom < ground - 245 * zoom);
    assert.ok(sky.bottom - sky.top >= 45 * ui);
    assert.ok(sky.right - sky.left >= 170 * ui);
    if (sky.left <= board.rageEnd) assert.ok(sky.top > board.bottom);
  }
});

void test('the flying ad and the safety board both clear the status row and the punchline after rotation', () => {
  for (const v of ALL) {
    const { board, sky, lane } = fitLayout(v);
    const top = Math.max(board.bottom, sky.bottom);
    assert.ok(sky.flightY - 30 * sky.flightScale > top);
    assert.ok(sky.flightY + 30 * sky.flightScale < lane);
    assert.ok(sky.signTop - 4 * sky.signScale > top);
    assert.ok(sky.signScale >= 0.45);
  }
});

void test('hit labels stay in their own half and yield the entire headline on a special', () => {
  for (const v of ALL) {
    const layout = fitLayout(v);
    const { sky, board, cx, zoom } = layout;
    const left = hitLabelArea(layout, -120, 'below');
    const right = hitLabelArea(layout, cx, 'below');
    assert.ok(left.right <= cx - 110 * zoom);
    assert.ok(right.left >= cx + 110 * zoom);
    for (const box of [left, right]) {
      assert.ok(box.top > Math.max(board.bottom, sky.bottom));
      assert.ok(box.left >= board.left && box.right <= board.right);
      assert.ok(box.right - box.left > 74);
      assert.ok(box.bottom - box.top > 40);
    }
  }
  assert.equal(
    splitCallout('TWO DAYS FROM RETIREMENT', 16),
    'TWO DAYS FROM\nRETIREMENT',
  );
  assert.equal(
    splitCallout('1069 KM/H\nTICKET ISSUED', 12),
    '1069 KM/H\nTICKET ISSUED',
  );
});

void test('a score beside the jumping pony leaves the fatality count legible with or without a headline', () => {
  for (const v of ALL) {
    const layout = fitLayout(v);
    const { board, sky } = layout;
    const east = board.left + 179 * sky.signScale;
    const north = sky.signTop - 4 * sky.signScale;
    const south = sky.signTop + 106 * sky.signScale;
    for (const room of ['wave', 'below'] as const) {
      const label = hitLabelArea(layout, 0, room);
      assert.ok(
        label.left >= east || label.top >= south || label.bottom <= north,
        `score overlaps the record at ${v.width}×${v.height}`,
      );
    }
  }
});

void test('twelve real misses get two heckles and Assquake takes precedence over both', () => {
  const s = createFury({ seed: 11 });
  const calls = [];
  for (let tick = 0; tick < 120; tick += 1) {
    if (tick % 10 === 0) tapFury(s, tick % 20 ? 1 : -1);
    stepFury(s);
    if (s.events.some((e) => e.type === 'kick')) {
      const line = airObituary(s);
      if (line) calls.push([s.tally.whiffs, line]);
    }
    s.events.length = 0;
  }
  assert.equal(s.tally.whiffs, 12);
  assert.deepEqual(calls, [
    [1, 'WHIFF!'],
    [12, 'EAT SHIT, AIR!'],
  ]);
  s.tally.hits = specialCost(s.stop);
  s.tally.drawnSpecial = 'quake';
  while (s.phase === 'intro') stepFury(s);
  assert.equal(airObituary(s), 'EAT SHIT, AIR!');
  tapFury(s, 'S');
  stepFury(s);
  assert.equal(s.meter.special?.id, 'quake');
  assert.equal(airObituary(s), null);
});

void test('a fresh safety board resets its record even if the last board also showed zero seconds', () => {
  const layout = fitLayout(viewport(844, 390));
  const sign = new SafetySign();
  const record = () =>
    sign.view.children.flatMap((child) =>
      'text' in child &&
      typeof child.text === 'string' &&
      child.text.startsWith('SITE RECORD')
        ? [child.text]
        : [],
    );
  sign.report(0, 0);
  sign.update(5, 0, layout);
  sign.report(1, 5);
  sign.update(5, 0, layout);
  assert.deepEqual(record(), ['SITE RECORD: 5']);
  sign.reset();
  sign.report(1, 6);
  sign.update(6, 0, layout);
  assert.deepEqual(record(), ['SITE RECORD: 0']);
});

void test('a boss grade stays on its own side of a short phone even with only a right-hand notch', () => {
  const screen = viewport(568, 320, 0, 0, 21);
  const tilted = { ...screen, safe: { ...screen.safe, right: 59 } };
  for (const view of [...ALL, tilted]) {
    const layout = fitLayout(view);
    const { cx, board, sky } = layout;
    for (const room of ['boss', 'wings'] as const) {
      const left = hitLabelArea(layout, 0, room);
      const right = hitLabelArea(layout, view.width, room);
      assert.ok(left.right < cx && right.left > cx);
      for (const box of [left, right]) {
        assert.ok(box.right - box.left > 40);
        assert.ok(box.top >= sky.bout.top && box.bottom <= sky.bout.bottom);
        assert.ok(box.payTop + box.payHeight < box.bottom);
      }
      if (board.split) {
        assert.ok(left.left > board.left + board.bout.flank);
        assert.ok(right.right < board.bout.right - board.bout.flank);
      }
    }
  }
});

void test('Hoofnado keeps its two-step punchline on one line between short phone score columns', (t) => {
  letteringCanvas(t);
  const { s } = bossBout(21);
  const banner = new Banner();
  t.after(() => banner.view.destroy({ children: true }));
  banner.show({ title: 'HOOFNADO', sub: 'THE TWO-STEP OF DOOM' });
  for (const screen of [viewport(568, 320), viewport(568, 320, 44, 0, 21)]) {
    const layout = fitLayout(screen);
    banner.update(s, layout, 0.13);
    const sub = banner.view.children[1];
    if (!sub || !('text' in sub)) assert.fail('missing gag');
    assert.equal(sub.visible, true);
    assert.equal(sub.text, 'THE TWO-STEP OF DOOM');
    const bounds = sub.getBounds();
    assert.ok(bounds.minX >= layout.sky.ring.left - 0.01);
    assert.ok(bounds.maxX <= layout.sky.ring.right + 0.01);
  }
});

function satellite(t: TestContext, banks = 0) {
  const { s } = bossBout(19);
  const banner = new Banner();
  t.after(() => banner.view.destroy({ children: true }));
  for (const actor of (['piggy', 'biggles', 'brunnhilde'] as const).slice(
    0,
    banks,
  )) {
    const pig = marchingSheep(s, s.time + 0.4, -1);
    pig.actor = actor;
    pig.kind = 'pinata';
    pig.flips = 3;
    pig.path = {
      type: 'arc',
      at: s.time - 0.4,
      span: 0.8,
      from: -92,
      to: 92,
      apex: 250,
    };
  }
  s.tally.hits = specialCost(s.stop);
  playButtons(s, 'S');
  assert.equal(s.meter.special?.id, 'orbital');
  banner.show({
    move: 'orbital',
    title: SPECIALS.orbital.name,
    sub: SPECIALS.orbital.cry,
  });
  const line = (layout: ReturnType<typeof fitLayout>, dt: number) => {
    banner.update(s, layout, dt);
    const [title] = posterLines(banner.view.children);
    if (!title) assert.fail('Missing satellite call');
    return title;
  };
  return { s, banner, line };
}

void test('the live laser uses vacant grade space between the bosses through a turn and gives both sides back on expiry', (t) => {
  letteringCanvas(t);
  const { s, banner, line } = satellite(t);
  const short = fitLayout(viewport(568, 320, 44, 0, 21));
  const plain = viewport(568, 320, 0, 0, 21);
  const right = { ...plain, safe: { ...plain.safe, right: 44 } };
  for (const [dt, word] of [
    [0.25, SPECIALS.orbital.name],
    [0.7, SPECIALS.orbital.cry],
  ] as const) {
    line(short, dt);
    for (const layout of [
      short,
      fitLayout(right),
      fitLayout(viewport(568, 320, 47, 0, 21)),
      fitLayout(viewport(568, 320, 59, 0, 21)),
    ]) {
      const title = line(layout, 0);
      assert.equal(title.text, word);
      const b = title.getBounds();
      const { board, ui } = layout;
      assert.ok(b.height >= 10, word + ' ' + b.height);
      assert.ok(b.minX > board.left + board.bout.flank);
      assert.ok(b.maxX < board.bout.right - board.bout.flank);
      assert.ok(b.minY > board.bout.gaugeY + 13 * ui);
      assert.ok(b.maxY <= layout.sky.orbitBout.bottom + 0.01);
      for (const x of [0, layout.width])
        assert.ok(b.maxY < hitLabelArea(layout, x, banner.room(s)).payTop);
    }
  }
  // The sim can retire the attack between two paints.
  for (let tick = 0; tick < SPECIAL_TICKS.orbital; tick++) playButtons(s);
  assert.equal(banner.room(s), 'wings');
  const last = line(short, 0).getBounds();
  assert.ok(last.minX >= short.sky.ring.left - 0.01);
  assert.ok(last.maxX <= short.sky.ring.right + 0.01);
});

void test('two or three airborne banks leave the satellite beside their arcs and below the left plate through the split', (t) => {
  letteringCanvas(t);
  const art = new FuryArt();
  t.after(() => art.dispose());
  for (const count of [2, 3]) {
    const { s, banner, line } = satellite(t, count);
    const layout = fitLayout(viewport(568, 320, 44, 0, 21));
    const { board, ui, cx, zoom } = layout;
    for (const dt of [0.25, 0.7]) {
      const b = line(layout, dt).getBounds();
      assert.ok(b.height >= 10);
      assert.ok(b.minX >= board.left - 0.01 && b.maxX < cx - 160 * zoom);
      assert.ok(b.minY > board.bout.statusY + 22 * ui);
      assert.ok(b.maxY < board.bottom);
    }
    s.phase = 'clear';
    banner.show({ title: 'YEETED!', ink: art.handbill('verdict') });
    banner.update(s, layout, KNOCKOUT_CUES.verdict + 0.2);
    assert.equal(banner.view.getChildByLabel('yeeted')?.visible, true);
    assert.equal(banner.room(s), 'hidden');
  }
});
