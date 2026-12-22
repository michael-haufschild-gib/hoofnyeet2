import { bookScenery } from '../../../src/view/scenery/booking';
import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { wound } from '../../../src/sim/combat/blast';
import { venueAt } from '../../../src/sim/content/venues';
import type { FuryAction } from '../../../src/sim/def';
import { createFury } from '../../../src/sim/sim';
import { STEP } from '../../../src/sim/tuning';
import { Radar } from '../../../src/view/arena/radar';
import { Banner } from '../../../src/view/banner';
import type { Show } from '../../../src/view/show';
import { announceLevel } from '../../../src/view/showrunner';
import { letteringCanvas, posterLines } from '../../support/lettering';
import { courtLayout } from './observatory';
import { GADGETS, PERK_IDS } from '../../../src/sim/types/perk-ids';
import { venuePainting } from '../../../src/view/players/program';
import { Painting } from '../../../src/view/scenery/painting';
import { lessonWave, marchingSheep, playButtons } from '../../combat/entrants';
import { bossBout, firstExchange } from '../../combat/late-cast';
import { theatre } from '../../support/theatre';
import { closeToPin, pieceOfShowground } from '../box-seat';
import { hangPainting } from '../workshop';

async function service(t: TestContext, level: number) {
  const state = lessonWave(level);
  const art = theatre(t, 1536, 1024);
  await art.prepareCommon();
  await art.prepareStop(state.route, state.stop);
  const venue = venueAt(state.route, state.stop);
  const plate = art.get(venuePainting(venue));
  await bookScenery(venue.level);
  function seat() {
    const paper = new Painting(plate, art, venue, 0);
    const fit = hangPainting(t, paper);
    const find = (label: string) => pieceOfShowground(paper.view, label);
    const draw = (time: number) => paper.place(0, time, 3);
    draw(0);
    return { paper, find, fit, draw };
  }
  return { ...seat(), state, art, seat };
}

function visibleProp(
  layout: ReturnType<typeof courtLayout>,
  tick: number,
  banner: Banner,
  { x, y }: { x: number; y: number },
) {
  const mark = layout.width + 'px, tick ' + tick;
  assert.ok(x > 12 && x < layout.width - 12, mark);
  assert.ok(y < layout.lane - 12, mark);
  for (const line of posterLines(banner.view.children)) {
    const b = line.getBounds();
    const dx = Math.max(b.minX - x, x - b.maxX);
    const dy = Math.max(b.minY - y, y - b.maxY);
    assert.ok(Math.max(dx, dy) > 4, mark + ' ' + line.text);
  }
}

void test('the Cheese Moon heist keeps the pilot and the captured crown out of both opening cards as the phone turns', async (t) => {
  letteringCanvas(t);
  const { paper, draw, find } = await service(t, 5);
  const resume = { ...createFury({ seed: 11 }).checkpoint, stop: 4 };
  const s = createFury({ seed: 11, resume });
  const banner = new Banner();
  t.after(() => banner.view.destroy({ children: true }));
  announceLevel({ banner } as Show, s, true);
  const screens = [
    courtLayout(320, 568),
    courtLayout(568, 320),
    courtLayout(390, 844),
    courtLayout(320, 480),
    courtLayout(844, 390, 44),
    courtLayout(480, 320, 44),
    courtLayout(1280, 720),
  ];
  const pilot = find('punctured helmet');
  const crown = find('crown');
  const king = find('dairy king');
  const grip = find('grabber');
  for (let tick = 0; tick <= 360; tick += 8) {
    while (s.step < tick) playButtons(s);
    const title = tick < 180 ? 'LEVEL 5' : 'MADNESS ×2';
    let dt = tick ? 8 * STEP : 0;
    for (const layout of screens) {
      banner.update(s, layout, dt);
      dt = 0;
      paper.fit(layout.width, layout.ground, layout.lane);
      draw(s.time);
      const lines = posterLines(banner.view.children);
      assert.equal(lines[0]?.text, title);
      assert.equal(lines.length, 2);
      const gem = crown.getGlobalPosition();
      if (tick >= 168) {
        const tip = grip.toGlobal({ x: -34 / 0.64, y: 0 });
        closeToPin(tip.x, gem.x);
        closeToPin(tip.y, gem.y);
      }
      visibleProp(layout, tick, banner, gem);
      visibleProp(layout, tick, banner, king.toGlobal({ x: 83, y: 48 }));
      visibleProp(layout, tick, banner, pilot.getGlobalPosition());
    }
  }
});

void test('the Moon tow keeps the king and carriage clear of the track camera on wide stages', async (t) => {
  const { paper, art, draw, find } = await service(t, 5);
  const radar = new Radar(art, () => 0.5);
  t.after(() => radar.view.destroy({ children: true }));
  const cart = find('carriage');
  const layouts = [
    courtLayout(480, 320, 44),
    courtLayout(568, 320),
    courtLayout(844, 390),
    courtLayout(1024, 768),
    courtLayout(1280, 720),
    courtLayout(854, 248),
  ];
  for (let tick = 8; tick <= 376; tick += 8) {
    radar.update(tick * STEP, 8 * STEP, 0);
    for (const layout of layouts) {
      paper.fit(layout.width, layout.ground, layout.lane);
      draw(tick * STEP);
      const edge = layout.cx + layout.zoom * radar.head.getBounds().minX;
      const gap = edge - cart.getBounds().maxX;
      assert.ok(gap > 4, layout.width + 'px, tick ' + tick + ', gap ' + gap);
    }
  }
});

void test('a Moon whiff leaves the cabin sealed and only landed changes of side reverse the milk jet', async (t) => {
  const { paper, state: s, find, draw } = await service(t, 5);
  s.wave = 1;
  marchingSheep(s, 30, -1);
  const orbit = find('milk orbit');
  const cow = find('punctured helmet');
  const jet = find('milk jet');
  function strike(at: number, left: boolean, hit: boolean) {
    while (s.step < at) playButtons(s);
    draw(s.time);
    if (hit) marchingSheep(s, s.time, left ? -1 : 1);
    const events = playButtons(s, left ? 'L' : 'R');
    const kick = events.find((e) => e.type === 'kick');
    assert.equal(kick?.grade, hit ? 'perfect' : 'whiff');
    paper.read(s, events);
    paper.react(s);
  }
  function direction(tick: number) {
    draw(tick * STEP);
    const x = orbit.x - 850;
    const y = orbit.y - 380;
    draw((tick + 6) * STEP);
    const pin = cow.toGlobal({ x: 126, y: 72 });
    const milk = jet.getGlobalPosition();
    closeToPin(pin.x, milk.x);
    closeToPin(pin.y, milk.y);
    return Math.sign(x * (orbit.y - 380) - y * (orbit.x - 850));
  }
  strike(0, false, false);
  draw(0.3);
  assert.equal(jet.visible, false);
  const hatch = find('saucer').toGlobal({ x: 80, y: 26 });
  closeToPin(orbit.getGlobalPosition().x, hatch.x);
  closeToPin(orbit.getGlobalPosition().y, hatch.y);
  strike(40, true, true);
  assert.equal(direction(148), -1);
  assert.equal(jet.visible, true);
  strike(160, false, false);
  assert.equal(direction(175), -1);
  strike(190, false, true);
  assert.equal(direction(215), 1);
  strike(250, false, true);
  assert.equal(direction(275), 1);
  strike(320, true, true);
  assert.equal(direction(379), -1);
  for (const name of ['orbiting cheese', 'orbiting brain', 'orbiting mouse'])
    assert.equal(find(name).visible, true);
});

async function closing(t: TestContext, level: number) {
  const stage = await service(t, level);
  const { s, host } = bossBout(level - 1);
  firstExchange(s, host);
  const { paper, draw } = stage;
  wound(s, host, 1, 'kick', 'perfect');
  paper.react(s);
  draw(2);
  const finish = () => {
    assert.equal(wound(s, host, host.hp, 'kick', 'perfect'), true);
    const events = playButtons(s);
    assert.equal(s.phase, 'clear');
    paper.read(s, events);
    paper.react(s);
    return events;
  };
  return { ...stage, s, finish };
}

const orders = ['immediate', 'bribe', 'sold out'] as const;

// Track acceleration is 700 units/s² until cruise. The painting takes 8% of the roll.
function roadShift(n: number, zoom: number) {
  return -0.08 * zoom * 350 * n * (n + 1) * STEP * STEP;
}

async function supper(t: TestContext, purchase: (typeof orders)[number]) {
  const stage = await closing(t, 8);
  const { find, finish, paper, s } = stage;
  const arm = find('self service');
  const lid = find('cloche');
  const meat = find('near drumstick');
  const leg = find('escapee');
  const blade = find('carving knife');
  const pose = () => [arm.visible, meat.visible, leg.visible];
  assert.deepEqual(pose(), [false, true, false]);
  const y = lid.y;
  finish();
  const earned = s.step;
  if (purchase === 'sold out')
    s.perks.push(...PERK_IDS, ...GADGETS, ...GADGETS);
  const elapsed = () => 2 + (s.step - earned) * STEP;
  function tick(...input: FuryAction[]) {
    paper.read(s, playButtons(s, ...input));
    paper.react(s);
    stage.draw(elapsed());
  }
  function wait(ticks: number) {
    for (let i = 0; i < ticks; i++) tick();
  }
  wait(66);
  assert.ok(lid.y < y - 120);
  const raised = blade.y;
  tick('R');
  wait(347);
  assert.deepEqual(pose(), [true, true, false]);
  if (purchase !== 'sold out') {
    assert.equal(s.phase, 'pick');
    if (purchase === 'bribe') {
      wait(1440);
      const coins = s.tally.coins;
      tick('X');
      assert.deepEqual([s.rerolls, s.tally.coins], [1, coins - 10]);
      assert.deepEqual(pose(), [true, true, false]);
      closeToPin(blade.y, raised);
    }
    tick({ pick: 0 });
  }
  assert.equal(s.phase, 'travel');
  const start = s.step;
  const { zoom } = stage.fit(320, 568);
  function seek(n: number) {
    wait(start + n - 1 - s.step);
    paper.place(roadShift(n, zoom), elapsed(), 3);
  }
  return { ...stage, blade, leg, meat, raised, seek, pose, elapsed };
}

for (const purchase of orders) {
  void test(`the Last Supper holds for ${purchase} and carves once on the road before the next stop`, async (t) => {
    const { blade, leg, meat, pose, raised, seek, seat, s } = await supper(
      t,
      purchase,
    );
    seek(19);
    closeToPin(blade.y, raised);
    seek(43);
    assert.ok(blade.y > raised + 130 && blade.y < meat.y);
    assert.deepEqual(pose(), [true, true, false]);
    for (const tick of [44, 58]) {
      seek(tick);
      const edge = blade.getGlobalPosition();
      const hip = meat.getGlobalPosition();
      closeToPin(edge.x, hip.x);
      closeToPin(edge.y, hip.y);
      assert.deepEqual(pose(), [true, true, true]);
    }
    seek(64);
    assert.deepEqual(pose(), [true, false, true]);
    seek(73);
    assert.ok(Math.abs(leg.rotation - Math.PI) < 0.15);
    seek(103);
    assert.deepEqual(pose(), [false, false, true]);
    const origin = leg.getGlobalPosition();
    seek(140);
    assert.ok(leg.getGlobalPosition().x < origin.x - 35);
    seek(209);
    assert.deepEqual(pose(), [false, false, false]);
    assert.equal(s.phase, 'travel');
    seek(purchase === 'sold out' ? 217 : 216);
    assert.deepEqual([s.stop, s.phase], [8, 'intro']);
    const retry = seat();
    retry.paper.read(s, [{ type: 'phase', phase: 'travel' }]);
    retry.draw(14);
    assert.equal(retry.find('self service').visible, false);
    assert.equal(retry.find('near drumstick').visible, true);
  });
}

void test('turning the Supper road mid-chop holds the handle and keeps the flip above the lane', async (t) => {
  const { fit, find, paper, elapsed, seek, blade, meat, leg, s, art } =
    await supper(t, 'immediate');
  const sleeve = find('carving arm');
  art.keepTrip(s.route, s.stop + 1, { departing: paper.view });
  const sizes = [
    [320, 480],
    [568, 320],
    [320, 568],
    [844, 390],
    [320, 748],
    [1024, 768],
    [390, 844],
    [1280, 720],
    [1280, 800],
    [1440, 900],
    [2280, 720],
  ] as const;
  for (const n of [15, 35, 44, 58, 73, 103, 135]) {
    seek(n);
    for (const [width, height] of sizes) {
      const { lane, zoom, board, cx, sky } = fit(width, height);
      const shift = roadShift(n, zoom);
      paper.place(shift, elapsed(), height > width ? 3 : 0);
      const part = n <= 58 ? blade : leg;
      const box = part.getBounds();
      assert.ok(box.minX > 0 && box.maxX < width);
      assert.ok(box.minY > 0 && box.maxY < lane);
      if (n >= 58) {
        // Keep the face clear of a 44-unit hat and its sway, including through the flip.
        const face = find('dinner shades').getGlobalPosition();
        const m = leg.getGlobalTransform();
        const radius = 42 * Math.hypot(m.a, m.b);
        assert.ok(face.x + radius < cx - 32 * zoom, width + ' at ' + n);
        if (board.split) assert.ok(face.x - radius > board.rageEnd);
      }
      if (part === leg) {
        assert.equal(leg.visible, true);
        assert.equal(meat.visible, false);
        continue;
      }
      assert.equal(find('self service').visible, true);
      if (board.split)
        assert.ok(box.minX > board.rageEnd && box.maxX < board.weaponStart);
      const handle = blade.toGlobal({ x: 102, y: -66 });
      const hand = sleeve.toGlobal({ x: 107, y: 76 });
      closeToPin(handle.x, hand.x);
      closeToPin(handle.y, hand.y);
      if (n >= 44) {
        const sign = board.left + 177 * sky.signScale + shift / 0.08;
        assert.ok(blade.toGlobal({ x: -56, y: 0 }).x > sign);
        assert.ok(blade.toGlobal({ x: 55, y: 0 }).x < cx - 10 * zoom);
        const knee = meat.getGlobalPosition();
        closeToPin(knee.x, blade.getGlobalPosition().x);
        closeToPin(knee.y, blade.getGlobalPosition().y);
      }
    }
  }
});
