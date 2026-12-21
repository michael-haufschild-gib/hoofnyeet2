import assert from 'node:assert/strict';
import test from 'node:test';
import { specialCharge } from '../../../src/sim/combat/charge';
import { plusOneAt } from '../../../src/sim/content/realms';
import { TRICKS } from '../../../src/sim/gear/tricks';
import { STEP } from '../../../src/sim/tuning';
import { SUPERS } from '../../../src/sim/types/auto';
import { specialCost } from '../../../src/sim/types/special';
import type { FuryAction } from '../../../src/sim/def';
import { Banner } from '../../../src/view/banner';
import { BossGauge } from '../../../src/view/controls/gauge';
import { headlineArea } from '../../../src/view/controls/headline';
import { playButtons } from '../../combat/entrants';
import { perfectBot } from '../../support/fury-bot';
import { letteringCanvas, posterLines } from '../../support/lettering';
import { closeToPin } from '../box-seat';
import type { FuryEvent } from '../../../src/sim/types/types';
import { continueDome, courtLayout, observatory } from './observatory';

void test('the Dome seats its crown in the lens on level 200 and keeps the old sneeze on level 56', async (t) => {
  const fresh = await observatory(t);
  const old = fresh(56);
  const last = fresh();
  for (const show of [old, last]) {
    show.place(4.68);
    assert.equal(show.crown.y, 80);
    show.place(6.89);
    show.hit();
    show.place(7.46);
    assert.ok(Math.abs(show.crown.x - show.egg.x) < 6);
    show.place(8.28);
  }
  assert.ok(last.crown.x < old.crown.x - 40);
  old.place(10);
  last.place(10);
  assert.equal(old.egg.scale.x, 1);
  assert.equal(old.crown.x, 965);
  assert.ok(last.egg.scale.x > 1.1);
  last.pinned();
});

void test('a continued or retried level 200 earns one capture on the same banked hoof after the count-in', async (t) => {
  const fresh = await observatory(t);
  const times: number[] = [];
  for (const again of [false, true]) {
    const s = continueDome(again);
    const { paper, egg, place, pinned, crown } = fresh();
    const taps: FuryAction[] = [];
    let struck = 0;
    while (s.step < 3500 && (!struck || s.step - struck < 320)) {
      taps.length = 0;
      perfectBot(s, (action) => taps.push(action));
      const events = playButtons(s, ...taps);
      paper.read(s, events);
      paper.react(s);
      place(s.time);
      if (struck) continue;
      assert.equal(egg.scale.x, 1);
      if (
        s.wave === 1 &&
        specialCharge(s) === specialCost(s.stop) &&
        events.some((e) => e.type === 'kick' && e.d > 0)
      ) {
        struck = s.step;
        times.push(struck);
        assert.ok(crown.y < 170);
      }
    }
    pinned();
    assert.ok(egg.scale.x > 1.1);
  }
  assert.deepEqual(times, [2249, 2609]);
});

function courtCall(ev: FuryEvent, banner: Banner) {
  if (ev.type === 'trick' && ev.id === 'nado') {
    const { name, cry } = TRICKS[ev.id];
    banner.show({ title: name, sub: cry, move: 'trick', minor: true });
    return true;
  }
  if (ev.type !== 'super' || ev.weapon !== 'vortex') return false;
  const weapon = SUPERS.find((w) => w.id === ev.weapon);
  if (!weapon) throw new Error('Missing Black Hole');
  banner.show({ title: weapon.name, sub: weapon.cry, move: 'auto' });
  return true;
}

void test('the banked L200 crown flies clear of Hoofnado and Black Hole through a turn without taking over POWER or KO', async (t) => {
  letteringCanvas(t);
  const fresh = await observatory(t);
  const { paper, place, find, crown, pinned } = fresh();
  const brow = find('brow');
  const s = continueDome(false);
  const banner = new Banner();
  t.after(() => banner.view.destroy({ children: true }));
  const screens = [
    courtLayout(568, 320),
    courtLayout(320, 568),
    courtLayout(390, 844),
    courtLayout(480, 320),
    courtLayout(480, 320, 44),
    courtLayout(568, 320, 59),
    courtLayout(568, 320, 59, 20),
    courtLayout(480, 320, 44, 20),
    courtLayout(844, 390, 44),
    courtLayout(1280, 720),
  ];
  const cues: number[] = [];
  const taps: FuryAction[] = [];
  while (s.step < 2550) {
    taps.length = 0;
    perfectBot(s, (action) => taps.push(action));
    const events = playButtons(s, ...taps);
    paper.read(s, events);
    for (const ev of events)
      if (s.step >= 2300 && courtCall(ev, banner)) cues.push(s.step);
    paper.react(s);
    place(s.time);
    if (s.step < 2316) continue;
    let dt = STEP;
    for (const layout of screens) {
      banner.update(s, layout, dt);
      dt = 0;
      if (s.step < 2376 || s.step % 3) continue;
      paper.fit(layout.width, layout.ground, layout.lane);
      paper.react(s, layout);
      place(s.time);
      if (s.step >= 2455) pinned();
      const target = (s.step < 2455 ? crown : brow).getBounds();
      const words = posterLines(banner.view.children);
      assert.equal(words.length, 2);
      const x = (target.minX + target.maxX) / 2;
      const y = (target.minY + target.maxY) / 2;
      if (layout.board.shallow)
        assert.ok(
          y > layout.board.numbersY + 15 * layout.ui,
          'coin at ' + s.step,
        );
      if (layout.board.split && x >= layout.board.weaponStart)
        assert.ok(
          y > layout.board.gaugeY + 13 * layout.ui,
          'AUTO at ' + s.step,
        );
      for (const line of words) {
        const mark = line.getBounds();
        assert.ok(
          x < mark.minX - 3 ||
            x > mark.maxX + 3 ||
            y < mark.minY - 3 ||
            y > mark.maxY + 3,
          layout.width + ' at ' + s.step + ' under ' + line.text,
        );
      }
      const paid = { title: 'THE LAST BARBECUE', move: 'command' } as const;
      assert.equal(headlineArea(s, layout, false, null, paid), layout.sky);
    }
  }
  assert.deepEqual(cues, [2316, 2426, 2503]);
  s.phase = 'clear';
  const screen = courtLayout(568, 320);
  assert.equal(
    headlineArea(s, screen, false, null, { title: 'RANK S' }),
    screen.sky,
  );
});

void test('the portrait return keeps its boss challenge and Auto inside separate lanes while ordinary visits use the full bill', async (t) => {
  const fresh = await observatory(t);
  const { s, hit, place, find, paper } = fresh();
  const opening = { title: 'SMASH THE WALL!', billing: 2 } as const;
  const auto = { title: 'BLACK HOLE', move: 'auto' } as const;
  const paid = { title: 'THE LAST BARBECUE', move: 'command' } as const;
  hit();
  for (const layout of [
    courtLayout(320, 568),
    courtLayout(390, 844),
    courtLayout(768, 1024),
  ]) {
    const { ring } = layout.sky;
    const card = headlineArea(s, layout, true, null, opening);
    const receipt = headlineArea(s, layout, false, null, auto);
    assert.ok(receipt.left >= ring.left && receipt.right <= ring.right);
    assert.ok(receipt.right - receipt.left >= 80 * layout.ui);
    assert.ok(card.right - card.left > 145 * layout.ui);
    assert.equal(headlineArea(s, layout, false, null, paid), ring);
    paper.fit(layout.width, layout.ground, layout.lane);
    paper.react(s, layout);
    const eye = find('brow');
    for (let i = 0; i < 62; i++) {
      place(2.29 + i / 30);
      const face = eye.getBounds();
      assert.ok(face.maxX < card.left);
      assert.ok((face.minX + face.maxX) / 2 < receipt.left);
    }
  }
  const layout = courtLayout(320, 568);
  assert.equal(
    headlineArea(fresh(56).s, layout, false, null, auto),
    layout.sky.ring,
  );
  assert.equal(
    headlineArea({ ...s, route: ['farm'] }, layout, false, null, auto),
    layout.sky.ring,
  );
});

void test('the trapped king strains below the notched second plate without burying the brass lip in the lane', async (t) => {
  letteringCanvas(t);
  const fresh = await observatory(t);
  const { s, guest, paper, hit, place, crown, find, egg, pinned } = fresh();
  const gauge = new BossGauge();
  t.after(() => gauge.destroy({ children: true, context: true }));
  const brow = find('brow');
  hit();
  const screens = [59, 44, 0].map((cut) => courtLayout(568, 320, cut));
  screens.push(courtLayout(568, 320, 59, 20));
  for (let frame = 0; frame < 68; frame++) {
    const seconds = 2.29 + frame / 30;
    for (const layout of screens) {
      const cut = layout.safe.right;
      paper.fit(layout.width, layout.ground, layout.lane);
      paper.react(s, layout);
      gauge.nameBoss(plusOneAt(s.route, s.stop), layout);
      gauge.track(s, guest, layout, false);
      const plate = gauge.getBounds();
      place(seconds, frame % 2 ? 3 : 0);
      pinned();
      for (const piece of [crown, brow]) {
        const b = piece.getBounds();
        assert.ok(
          b.minY > plate.maxY || b.maxX < plate.minX,
          piece.label + ' at ' + cut + '/' + frame,
        );
      }
      assert.ok(egg.getBounds().maxY < layout.lane);
      assert.ok(egg.getGlobalPosition().x > layout.cx + 32 * layout.zoom);
    }
    if (frame % 8 === 0) paper.kick(frame % 16 ? 1 : -1);
  }
});

void test('the loaded cup squats on its own foot to clear the cutout and springs back after the catch', async (t) => {
  const fresh = await observatory(t);
  const { s, hit, paper, place, find } = fresh();
  const cup = find('cup');
  const dome = find('Omelette Dome');
  const layout = courtLayout(568, 320, 59);
  hit();
  paper.fit(layout.width, layout.ground, layout.lane);
  paper.react(s, layout);
  place(0);
  const foot = dome.toGlobal({ x: 896, y: 480 });
  for (const at of [0.54, 1.06, 1.72, 2.3]) {
    place(at);
    const base = cup.toGlobal({ x: 0, y: 118 });
    closeToPin(base.x, foot.x);
    closeToPin(base.y, foot.y);
    if (at === 1.06 || at === 1.72)
      assert.ok(cup.scale.y > 0.16 && cup.scale.y < 0.6);
    else assert.equal(cup.scale.y, 1);
  }
});

void test('the corked egg fights the moving barrel until the second boss falls even across skipped frames', async (t) => {
  const fresh = await observatory(t);
  const live = fresh(200, 0, 0.6);
  const skipped = fresh(200, 1);
  for (const show of [live, skipped]) {
    show.place(1);
    show.hit();
  }
  for (let i = 1; i <= 360; i++) live.place(1 + i / 120);
  live.pinned();
  const twist = live.egg.rotation;
  for (const show of [live, skipped]) {
    show.place(4.25);
    show.paper.kick(1);
    show.place(4.41, 0);
    show.pinned();
    assert.ok(Math.abs(show.egg.rotation - twist) > 0.08);
  }
  closeToPin(live.egg.x, skipped.egg.x);
  closeToPin(live.egg.y, skipped.egg.y);
  const tilt = live.egg.rotation;
  live.place(4.41);
  closeToPin(live.egg.rotation, tilt);
  live.knockOut(true);
  live.place(41);
  live.pinned();
  live.knockOut(false);
  live.place(41.25);
  assert.ok(live.egg.scale.x > 1);
  live.place(41.9);
  assert.equal(live.egg.scale.x, 1);
  assert.equal(live.crown.x, 965);
  const retry = fresh(200, 2);
  retry.place(41.9);
  assert.equal(retry.crown.x, 970);
  assert.equal(retry.egg.scale.x, 1);
});

void test('a left hoof at peak strain keeps the inner brass slide inside the tube', async (t) => {
  const fresh = await observatory(t);
  const { tube, place, hit, paper, pinned } = fresh();
  hit();
  place(2.515);
  paper.kick(-1);
  place(2.7);
  pinned();
  // The slide's opaque edge ends at +43. Keep a ten-pixel overlap under the brass collar.
  assert.ok(tube.x > 1227 && tube.x < 1233, 'telescope extension ' + tube.x);
});

void test('the royal launch clears the score and a struggling yolk stays on the moving lens above the lane on a turn', async (t) => {
  const fresh = await observatory(t);
  const { fit, place, hit, crown, egg, paper, pinned, find } = fresh();
  const hinge = find('pepper telescope');
  hit();
  const screens = [
    [320, 480],
    [568, 320],
    [320, 568],
    [844, 390],
    [390, 844],
    [1280, 720],
    [320, 748],
    [768, 1024],
    [2280, 720],
  ] as const;
  for (let n = 0; n <= 154; n++) {
    const at = 1.06 + n / 30;
    if (n % 8 === 5) paper.kick(n % 16 === 5 ? 1 : -1);
    for (const [width, height] of screens) {
      const { lane, board, cx, zoom } = fit(width, height);
      place(at, n % 2 === 0 ? 3 : 0);
      const body = n < 21 ? crown : egg;
      const b = body.getBounds();
      const note = width + ' at ' + n;
      if (height === 568 && n === 10)
        assert.ok(crown.getGlobalPosition().x < 85, note);
      assert.ok(b.minY > (board.split ? 0 : board.bottom), note);
      assert.ok(b.maxY < lane, note);
      assert.ok(b.minX > 0 && b.maxX < width, note);
      const pin = find('Omelette Dome').toGlobal({ x: 1157, y: 439 });
      const axle = hinge.getGlobalPosition();
      closeToPin(axle.x, pin.x);
      closeToPin(axle.y, pin.y);
      if (n >= 21) pinned();
      if (n < 38) continue;
      const contact = egg.toLocal(crown.getGlobalPosition());
      const radius = Math.hypot(contact.x - 47, contact.y - 47);
      assert.ok(radius > 24 && radius < 45, note + ' at radius ' + radius);
      const face = egg.getGlobalPosition();
      assert.ok(Math.abs(face.x - cx) > 32 * zoom, note);
      if (height === 568) assert.ok(face.x < 100, note);
      if (board.split) assert.ok(b.maxX < board.weaponStart, note);
    }
  }
});
