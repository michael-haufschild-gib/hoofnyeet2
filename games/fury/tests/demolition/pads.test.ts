import assert from 'node:assert/strict';
import test from 'node:test';
import type { ViewportInfo } from '../../../../packages/core/src/index';
import { demolitionPads, furyControls } from '../../src/controls';
import { FURY_INPUT, furyRunInput } from '../../src/input';

function screen(
  width: number,
  height: number,
  bottom = 0,
  top = 0,
  side = 0,
): ViewportInfo {
  return {
    width,
    height,
    safe: { top, bottom, left: side, right: side },
    dpr: 3,
  };
}

const screens = [
  screen(320, 480, 34),
  screen(320, 568),
  screen(390, 844, 34, 47),
  screen(768, 1024, 20, 24),
  screen(568, 320, 21, 0, 44),
  screen(844, 390, 21, 0, 47),
  screen(1280, 720),
  screen(2560, 1080),
];

void test('the bound map widens both demolition kicks over their partner keys and restores every control after the result', () => {
  let play = false;
  const input = furyRunInput(() => play);
  assert.equal(input.chords?.pairs, FURY_INPUT.chords?.pairs);
  assert.equal(input.chords?.release, FURY_INPUT.chords?.release);
  assert.equal(input.keys, FURY_INPUT.keys);
  assert.equal(input.pad, FURY_INPUT.pad);
  assert.equal(input.mouse, FURY_INPUT.mouse);
  const zones = [...(input.zones ?? [])];
  for (const view of screens) {
    const { pads } = furyControls(view);
    const hit = (x: number, y: number, mouse = false) =>
      zones.find((zone) => {
        const [l, t, w, h] = zone.rect(view);
        return (
          (!mouse || zone.mousePrimary) &&
          x >= l &&
          x < l + w &&
          y >= t &&
          y < t + h
        );
      })?.action;
    for (const round of [false, true, false]) {
      play = round;
      const keys = [pads.L, pads.P, pads.S, pads.R];
      const expected = round ? ['L', 'L', 'R', 'R'] : ['L', 'P', 'sDown', 'R'];
      for (const mouse of [false, true])
        assert.deepEqual(
          keys.map((p) => hit(p.x + p.w / 2, p.y + p.h / 2, mouse)),
          expected,
        );
      assert.equal(hit(view.width * 0.25, view.height * 0.25), 'L');
      assert.equal(hit(view.width * 0.75, view.height * 0.25), 'R');
    }
  }
});

void test('two live demolition pads stay under the same thumbs above safe insets in portrait and landscape', () => {
  for (const view of screens) {
    const regular = furyControls(view);
    const { L, R } = demolitionPads(regular);
    assert.equal(L.x, regular.pads.L.x);
    assert.equal(R.x + R.w, regular.pads.R.x + regular.pads.R.w);
    assert.equal(L.y, regular.pads.L.y);
    assert.equal(L.h, R.h);
    assert.ok(L.x + L.w < R.x);
    assert.ok(L.h >= 44);
    assert.ok(L.y + L.h <= view.height - view.safe.bottom);
    if (regular.portrait) assert.ok(L.y >= Math.round(view.height * 0.7));
  }
});
