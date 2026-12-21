import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { venueAt, type Venue } from '../../../src/sim/content/venues';
import { createFury } from '../../../src/sim/sim';
import { KNOCKOUT_TIME, STEP } from '../../../src/sim/tuning';
import { ambience } from '../../../src/view/ambience';
import { Arena } from '../../../src/view/arena/arena';
import { Litter } from '../../../src/view/arena/litter';
import { Milepost } from '../../../src/view/arena/milepost';
import { Acts } from '../../../src/view/gear/acts';
import { seatJudges } from '../../../src/view/gear/judges';
import { venuePainting } from '../../../src/view/players/program';
import { Painting } from '../../../src/view/scenery/painting';
import type { Show } from '../../../src/view/show';
import { fitLayout } from '../../../src/view/stage';
import { letteringCanvas, posterLines } from '../../support/lettering';
import { theatre } from '../../support/theatre';
import { knockoutScreen } from '../knockout';

async function departure(t: TestContext) {
  letteringCanvas(t);
  const art = theatre(t, 1536, 1024);
  await art.prepareCommon();
  const milepost = new Milepost();
  const actors = new Litter().view;
  const extras = new Acts(actors);
  const stage = { layout: fitLayout(knockoutScreen(390, 844)) };
  const arena = {
    milepost,
    scroll: 0,
    depart(venue: Venue, was: number) {
      Arena.prototype.depart.call(show.arena, venue, was);
    },
    omens: { mark() {} },
    sign: { report() {} },
  };
  const show = {
    art,
    stage,
    arena,
    extras,
    bodies: -1,
    cues: { play() {} },
  } as unknown as Show;
  t.after(() => {
    extras.clear();
    actors.destroy({ children: true });
    milepost.view.destroy({ children: true, context: true, style: true });
  });
  const s = createFury({ seed: 11 });
  s.stop = 184;
  s.phase = 'clear';
  s.tally.kills = 345;
  s.time = s.since + KNOCKOUT_TIME - STEP;
  ambience(show, s);
  assert.equal(milepost.up, false);
  s.time = s.since + KNOCKOUT_TIME;
  ambience(show, s);
  seatJudges(show, 'B');
  const words = posterLines(milepost.view.children);
  assert.deepEqual(
    words.map((c) => c.text),
    ['NOW LEAVING', 'EGG CUP NEBULA', 'POPULATION 345', '0'],
  );
  const zero = words[3];
  const seat = actors.getChildByLabel('seat', true);
  if (!zero || !seat) assert.fail('Missing yellow count or lid');
  let tick = 6728;
  function pose(at: number, layout = stage.layout, scroll = 0) {
    stage.layout = layout;
    const dt = (at - tick) * STEP;
    tick = at;
    extras.update(dt);
    milepost.update(dt, scroll, layout);
  }
  return { milepost, pose, seat, zero, words, show, s };
}

void test('the 345 victims of Egg Cup Nebula turn to zero above the raised lid and beside it after a turn', async (t) => {
  const { pose, seat, zero } = await departure(t);
  for (const tick of [6772, 6866, 6916]) {
    for (const [width, height, inset] of [
      [390, 844, false],
      [844, 390, true],
      [320, 480, false],
      [568, 320, true],
    ] as const) {
      const screen = knockoutScreen(width, height);
      if (inset) screen.safe = { left: 44, right: 44, top: 20, bottom: 20 };
      pose(tick, fitLayout(screen));
      const number = zero.getBounds();
      const lid = seat.getBounds();
      assert.ok(
        number.maxY < lid.minY ||
          number.minX > lid.maxX ||
          number.maxX < lid.minX,
        `${width}×${height} at T${tick}`,
      );
    }
  }
});

void test('the planted sign fits beneath the bill and inside both cutouts through rotation then travels one to one with the turf', async (t) => {
  const { milepost, pose, words } = await departure(t);
  for (const tick of [6760, 6950]) {
    for (const [width, height, top, right] of [
      [320, 568, 32, 0],
      [568, 320, 0, 0],
      [844, 390, 20, 44],
      [390, 844, 44, 0],
    ] as const) {
      const screen = knockoutScreen(width, height);
      screen.safe = { top, right, left: right, bottom: 0 };
      const fit = fitLayout(screen);
      pose(tick, fit);
      const bounds = milepost.view.getBounds();
      assert.ok(fit.cx + bounds.maxX * fit.zoom <= fit.board.right);
      assert.ok(fit.ground + bounds.minY * fit.zoom >= fit.sky.bottom);
      assert.ok(bounds.maxY >= 5 && bounds.maxY <= 7);
      const topLine = words[0]?.getBounds().minY;
      assert.ok(
        topLine &&
          fit.ground + topLine * fit.zoom > fit.board.statusY + 11 * fit.ui,
      );
    }
  }
  const start = milepost.view.getBounds().minX;
  pose(6950, undefined, 127);
  assert.ok(Math.abs(milepost.view.getBounds().minX - start + 127) < 0.001);
  milepost.clear();
  assert.equal(milepost.view.visible, false);
});

void test('only the Last Supper exit retracts below the running thigh when the turf starts rolling', async (t) => {
  const { milepost, show, s } = await departure(t);
  const { art } = show;
  milepost.clear();
  s.stop = 7;
  await art.prepareStop(s.route, s.stop);
  const venue = venueAt(s.route, s.stop);
  const paper = new Painting(art.get(venuePainting(venue)), art, venue, 0);
  t.after(() => paper.view.destroy({ children: true, context: true }));
  paper.place(0, 2, 3);
  paper.read(s, [{ type: 'phase', phase: 'clear' }]);
  ambience(show, s);
  paper.place(0, 5.45, 3);
  s.phase = 'travel';
  paper.read(s, [{ type: 'phase', phase: 'travel' }]);
  const face = paper.view.getChildByLabel('dinner shades', true);
  if (!face) assert.fail('No runner');
  for (const [width, height] of [
    [320, 568],
    [568, 320],
    [390, 844],
    [1280, 720],
  ] as const) {
    const layout = fitLayout(knockoutScreen(width, height));
    const { zoom, ground, lane } = layout;
    paper.fit(width, ground, lane);
    milepost.update(3, 0, layout);
    const y = milepost.view.getBounds().minY;
    assert.ok(y < -210);
    for (const n of [103, 125, 135, 158]) {
      const scroll = 350 * n * (n + 1) * STEP * STEP;
      paper.place(-0.08 * scroll * zoom, 5.45 + n * STEP, 3);
      milepost.update(0, scroll, layout);
      assert.equal(face.parent?.visible, true);
      assert.ok(
        ground + milepost.view.getBounds().minY * zoom > face.getBounds().maxY,
      );
    }
  }
  milepost.clear();
  s.stop = 199;
  s.phase = 'clear';
  ambience(show, s);
  const layout = fitLayout(knockoutScreen(390, 844));
  milepost.update(2, 350, layout);
  assert.ok(milepost.view.getBounds().minY < -280);
});
