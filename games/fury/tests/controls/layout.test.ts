import assert from 'node:assert/strict';
import test from 'node:test';
import type { ViewportInfo } from '../../../../packages/core/src/index';
import { furyControls, demolitionPads } from '../../src/controls';
import { fitLayout } from '../../src/view/stage';
import { FURY_INPUT, furyRunInput } from '../../src/input';
import { fitScoreboard } from '../../src/view/controls/scoreboard';

function screen(
  width: number,
  height: number,
  bottom = 0,
  top = 0,
  inset = 0,
): ViewportInfo {
  return {
    width,
    height,
    safe: { top, bottom, left: inset, right: inset },
    dpr: 3,
  };
}

const PHONES = [
  screen(320, 480, 34),
  screen(320, 568),
  screen(375, 667),
  screen(390, 844, 34, 47),
  screen(430, 932, 34, 59),
  screen(768, 1024, 20, 24),
];

const WIDE = [
  screen(568, 320, 21, 0, 44),
  screen(667, 375),
  screen(844, 390, 21, 0, 47),
  screen(1024, 768, 20, 24),
  screen(1280, 720),
  screen(2560, 1080),
];

void test('portrait keeps the existing play area and pairs Power and Special below the kicks with the same thumb centres', () => {
  for (const view of PHONES) {
    const {
      pads: { L, P, S, R },
      play,
      portrait,
    } = furyControls(view);
    assert.equal(portrait, true);
    assert.equal(play, Math.round(0.7 * view.height));
    assert.ok(L.y >= play);
    assert.equal(L.y, R.y);
    assert.equal(L.x, P.x);
    assert.equal(R.x, S.x);
    assert.equal(P.w, L.w);
    assert.equal(S.w, R.w);
    assert.equal(P.y, S.y);
    assert.ok(P.x + P.w < S.x);
    assert.ok(S.y > L.y + L.h);
    assert.ok(L.h >= S.h);
  }
});

void test('the touch pads keep one row at exactly 20:23 and stack one pixel taller', () => {
  for (const width of [320, 400, 480]) {
    const height = (width * 23) / 20;
    const { L, S, R } = furyControls(screen(width, height)).pads;
    assert.equal(S.y, L.y);
    assert.equal(S.y, R.y);
    const taller = furyControls(screen(width, height + 1)).pads;
    assert.ok(taller.S.y > taller.L.y + taller.L.h);
    assert.equal(taller.S.w, taller.R.w);
    assert.equal(taller.P.x, taller.L.x);
  }
});

void test('wide screens put Hoof and Yeet beside the safe edges with Power and Special beside their own thumb', () => {
  for (const view of WIDE) {
    const {
      pads: { L, P, S, R },
      play,
      portrait,
    } = furyControls(view);
    assert.equal(portrait, false);
    assert.equal(play, view.height);
    assert.equal(L.y, S.y);
    assert.equal(L.y, R.y);
    assert.ok(L.x + L.w < P.x);
    assert.ok(P.x + P.w < S.x);
    assert.equal(P.y, L.y);
    assert.equal(P.w, S.w);
    assert.ok(P.x - L.x - L.w < 17);
    assert.ok(R.x - S.x - S.w < 17);
    assert.ok(S.x + S.w < R.x);
    assert.ok(L.x - view.safe.left <= 16);
    assert.ok(Math.abs(view.width - R.x - R.w - L.x) < 0.01);
    assert.ok(Math.abs(S.x + S.w + P.x - view.width) < 0.01);
  }
});

void test('every drawn pad keeps a 44 px thumb target outside phone insets at any pixel ratio', () => {
  for (const view of PHONES.concat(WIDE)) {
    const controls = furyControls(view);
    assert.deepEqual(controls, furyControls({ ...view, dpr: 1 }));
    for (const action of ['L', 'R', 'P', 'S'] as const) {
      const { x, y, w, h } = controls.pads[action];
      const zone = FURY_INPUT.zones?.find(
        (z) => z.action === (action === 'S' ? 'sDown' : action),
      );
      assert.equal(zone?.mousePrimary, true);
      assert.deepEqual(zone?.rect(view), [x, y, w, h]);
      assert.ok(x >= view.safe.left && y >= view.safe.top);
      assert.ok(x + w <= view.width - view.safe.right);
      assert.ok(y + h <= view.height - view.safe.bottom);
      assert.ok(h >= 44 && w >= 44);
    }
  }
});

void test('the scoreboard keeps weapon charge separate from rage, pause and world announcements', () => {
  for (const view of PHONES.concat(WIDE)) {
    const controls = furyControls(view);
    const board = fitScoreboard(view, controls.ui);
    assert.ok(board.top >= view.safe.top);
    assert.ok(board.left >= view.safe.left);
    assert.ok(board.rageEnd < board.weaponStart);
    assert.ok(board.weaponStart + 145 * controls.ui <= board.beforePause);
    assert.ok(
      board.beforePause < view.width - Math.max(8, view.safe.right) - 44,
    );
    assert.ok(board.bottom <= controls.play * 0.35);
  }
});

void test('desktop pads lose ten percent on both axes with matching live and breaker targets, even on narrow windows', () => {
  let yard = false;
  const input = furyRunInput(() => yard, 'desktop');
  for (const view of [
    screen(1280, 720),
    screen(1600, 900),
    screen(800, 600),
    screen(530, 940),
    screen(844, 390),
  ]) {
    const old = furyControls(view, 'mobile');
    const stage = fitLayout(view, 'desktop');
    const { pads } = stage;
    assert.equal(stage.play, old.play);
    assert.equal(stage.ui, old.ui);
    yard = false;
    for (const key of ['L', 'P', 'S', 'R'] as const) {
      const { x, y, w, h, ui } = pads[key];
      assert.equal(w, Math.round(old.pads[key].w * 0.9));
      assert.equal(h, Math.round(old.pads[key].h * 0.9));
      assert.equal(ui, old.pads[key].ui * 0.9);
      const zone = input.zones?.find(
        (z) =>
          z.action === (key === 'S' ? 'sDown' : key) && z.rect(view)[2] > 0,
      );
      assert.deepEqual(zone?.rect(view), [x, y, w, h]);
    }
    assert.equal(pads.L.x, old.pads.L.x);
    assert.equal(pads.R.x + pads.R.w, old.pads.R.x + old.pads.R.w);
    assert.equal(pads.S.y + pads.S.h, old.pads.S.y + old.pads.S.h);
    yard = true;
    const smash = demolitionPads(stage);
    for (const k of ['L', 'R'] as const) {
      const { x, y, w, h } = smash[k];
      assert.deepEqual(input.zones?.find((z) => z.action === k)?.rect(view), [
        x,
        y,
        w,
        h,
      ]);
    }
  }
});

void test('a touch tablet uses the original full size buttons at desktop widths', () => {
  const { L, R, P, S } = fitLayout(screen(1280, 720), 'mobile').pads;
  assert.deepEqual(
    [L.x, L.y, L.w, L.h, P.x, S.x, R.x],
    [15, 579, 272, 126, 302, 706, 993],
  );
});
