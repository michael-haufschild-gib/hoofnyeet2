import assert from 'node:assert/strict';
import test, { before } from 'node:test';
import type { ViewportInfo } from '../../../../packages/core/src/index';
import { furyControls, demolitionPads } from '../../src/controls';
import { fitLayout } from '../../src/view/stage';
import { FURY_INPUT, furyRunInput } from '../../src/input';
import { fitScoreboard } from '../../src/view/controls/scoreboard';
import { BossGauge, Gauge } from '../../src/view/controls/gauge';
import { Banner } from '../../src/view/banner';
import { FuryArt } from '../../src/view/art';
import { CastMember } from '../../src/view/players/member';
import { headlinerRoom } from '../../src/view/headliners/dais';
import { bossBout, bossLaunch, firstExchange } from '../combat/late-cast';
import { stepOnce } from '../support/fury-bot';
import { posterLines } from '../support/lettering';
import { scoreboard } from './stand-fixture';
import { bookCompany } from '../../src/view/openers/booking';

before(() => bookCompany());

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

const SHALLOW = [
  screen(430, 235),
  screen(430, 235, 0, 22),
  screen(568, 320, 0, 22),
  screen(568, 320, 21, 22, 44),
  screen(568, 320, 21, 28, 44),
];

for (const stop of [95, 119]) {
  void test(`level ${stop + 1} keeps Blue's eyes clear of the armour across both throws on short screens`, async (t) => {
    const { s, host } = bossBout(stop);
    const { hud } = await scoreboard(t, s);
    const art = new FuryArt();
    const actor = new CastMember(art, s, host, false);
    t.after(() => {
      actor.sprite.destroy({ children: true });
      actor.shadow.destroy({ context: true });
      art.dispose();
    });
    const disc = actor.sprite.getChildByLabel('solar-disc', true);
    const bar = hud.view.children.find((c) => c instanceof BossGauge);
    if (!disc || !bar) assert.fail('Missing Blue or his armour');
    bossLaunch(s, host);
    const layouts = SHALLOW.map((v) => fitLayout(v));
    for (let tick = 0; tick < 35; tick++) {
      for (const layout of layouts) {
        hud.update(s, layout, 0);
        actor.place(s, host, s.time, layout.span, false, headlinerRoom(layout));
        const rail = bar.getBounds();
        // Upper rim of both ellipses in SunDisc's centred unit mesh.
        for (const x of [-0.085, 0.085]) {
          const point = disc.toGlobal({ x, y: -0.068 });
          const eye = layout.ground + point.y * layout.zoom;
          assert.ok(rail.maxY < eye - 1, `rail ${rail.maxY}, eye ${eye}`);
        }
      }
      stepOnce(s);
    }
  });
}

void test('the short boss bill leaves two readable lines below the numbers and the full level ticket returns on rotation', async (t) => {
  const { s, host } = bossBout(119);
  const { hud } = await scoreboard(t, s);
  const banner = new Banner();
  t.after(() => banner.view.destroy({ children: true }));
  bossLaunch(s, host);
  s.tally.combo = 3010;
  s.tally.coins = 354687;
  s.tally.score = s.checkpoint.tally.score = 200635970;
  banner.show({
    billing: 1,
    title: 'IT HAD A BROTHER',
    sub: 'KICK BOTH EGGS BACK',
  });
  for (const v of [...SHALLOW, screen(320, 568), screen(430, 235)]) {
    const layout = fitLayout(v);
    hud.update(s, layout, 0);
    banner.update(s, layout, 0.1);
    const labels = posterLines(hud.view.children);
    const lines = posterLines(banner.view.children);
    assert.deepEqual(
      lines.map((l) => l.text.replaceAll('\n', ' ')),
      ['IT HAD A BROTHER', 'KICK BOTH EGGS BACK'],
    );
    for (const line of lines)
      assert.ok(line.height >= 12, line.text + ' ' + line.height);
    assert.deepEqual(
      labels.map((l) => l.text),
      [
        v.width > v.height ? 'LV 120' : 'LEVEL 120',
        '200,635,970',
        '3010×',
        '354687',
      ],
    );
    if (!layout.portrait)
      for (const label of labels) assert.ok(label.height >= 11, label.text);
    assert.deepEqual(layout.pads, furyControls(v).pads);
    const instruments = hud.view.children.filter(
      (c) => c instanceof Gauge && c.visible,
    );
    assert.equal(instruments.length, 3);
    for (const item of instruments) {
      const bounds = item.getBounds();
      assert.ok(bounds.minY >= v.safe.top - 0.01);
      assert.ok(bounds.minX >= v.safe.left);
      assert.ok(bounds.maxX <= v.width - v.safe.right);
    }
  }
});

void test('both short-screen armour plates keep their own space as the nuke opens', async (t) => {
  const { s, host } = bossBout(55);
  const { hud } = await scoreboard(t, s);
  s.meter.armed = true;
  s.meter.weapon = 'nuke';
  s.tally.combo = 45;
  s.tally.coins = 354687;
  s.tally.score = s.checkpoint.tally.score = 200635970;
  for (const call of ['NUKE · WAIT FOR 2', 'NUKE BOTH!']) {
    if (call === 'NUKE BOTH!') firstExchange(s, host);
    for (const v of SHALLOW) {
      const layout = fitLayout(v);
      hud.update(s, layout, 0);
      const shown = hud.view.children.filter((c) => c.visible);
      const instruments = shown.filter((c) => c instanceof Gauge);
      assert.deepEqual(
        instruments.map((g) => g.title.text),
        [call, 'RAGE', 'CANNIBALEGG', 'HAND OF COD'],
      );
      for (const plate of instruments.slice(2))
        assert.ok(plate.title.height * plate.scale.y >= 14);
      // Use the whole ticket and the separate coin, omitting the ink on the ticket.
      const ticket = posterLines(shown)[0];
      const boxes = shown.filter((c) => c !== ticket).map((c) => c.getBounds());
      for (const [i, a] of boxes.entries()) {
        assert.ok(a.minX >= v.safe.left && a.minY >= v.safe.top - 0.01);
        assert.ok(a.maxX < v.width - Math.max(8, v.safe.right) - 44);
        for (const b of boxes.slice(i + 1))
          assert.ok(
            a.maxX < b.minX ||
              b.maxX < a.minX ||
              a.maxY < b.minY ||
              b.maxY < a.minY,
          );
      }
    }
  }
});
