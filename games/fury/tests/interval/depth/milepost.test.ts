import { mountPainting } from '../../scenery/workshop';
import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { standardRoute } from '../../../src/sim/content/realms';
import { venueAt, type Venue } from '../../../src/sim/content/venues';
import { createFury } from '../../../src/sim/sim';
import { KNOCKOUT_TIME, STEP } from '../../../src/sim/tuning';
import { ambience } from '../../../src/view/ambience';
import { Arena } from '../../../src/view/arena/arena';
import { Crowd } from '../../../src/view/arena/crowd';
import { Litter } from '../../../src/view/arena/litter';
import { Milepost } from '../../../src/view/arena/milepost';
import { SHOULDER } from '../../../src/view/arena/running-lane';
import { Acts } from '../../../src/view/gear/acts';
import { seatJudges } from '../../../src/view/gear/judges';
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
      [480, 270, true],
      [480, 320, true],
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

function narrowRoad(height: number, top: number) {
  const screen = knockoutScreen(480, height);
  screen.safe = { left: 44, right: 44, top, bottom: 20 };
  return fitLayout(screen);
}

void test('two cutouts leave the population board between the knockout awards above the retiring bill through turns', async (t) => {
  const { milepost, pose, words } = await departure(t);
  const [foot, plate] = milepost.view.children;
  if (!foot || !plate) assert.fail('Missing pole or sign');
  const narrow = [270, 320].flatMap((height) =>
    [0, 20].map((top) => narrowRoad(height, top)),
  );
  const upright = fitLayout(knockoutScreen(390, 844));
  for (let tick = 6748; tick <= 6990; tick += 2) {
    for (const layout of narrow) {
      pose(tick, layout);
      const { board, ground, zoom, cx, ui, sky } = layout;
      const left = board.left + board.flank;
      const right = Math.min(
        board.cashX - board.head,
        board.beforePause - 110 * ui,
      );
      const label = layout.height + '/' + board.top + ' at T' + tick;
      for (const part of [plate, ...words]) {
        const bounds = part.getBounds();
        assert.ok(cx + bounds.minX * zoom > left, 'points ' + label);
        assert.ok(cx + bounds.maxX * zoom < right, 'coins ' + label);
        assert.ok(ground + bounds.minY * zoom > board.top, 'inset ' + label);
        assert.ok(
          ground + bounds.maxY * zoom < sky.verdict.top,
          'bill ' + label,
        );
      }
      assert.ok(plate.getBounds().width * zoom >= 92, 'legible ' + label);
      assert.ok(Math.abs(foot.getBounds().maxY - 6) < 1, 'ground ' + label);
      assert.ok(Math.abs(foot.getBounds().maxX) > 40, 'middle fan ' + label);
    }
    pose(tick, upright);
    assert.equal(milepost.view.scale.x, 1);
    assert.ok(Math.abs(foot.getBounds().maxY - 6) < 1);
  }
  const fit = narrowRoad(270, 20);
  pose(6992, fit);
  const first = foot.getBounds().minX;
  const height = plate.getBounds().minY;
  pose(7100, fit, 250);
  assert.ok(Math.abs(foot.getBounds().minX - first + 250) < 0.001);
  assert.ok(
    plate.getBounds().minY > height,
    'post lowers under the returning gauges',
  );
});

void test('the phone post clears cheering faces through every stop and the moving rail on departure', async (t) => {
  letteringCanvas(t);
  const art = theatre(t);
  await art.prepareCommon();
  const crowd = new Crowd(art);
  const post = new Milepost();
  t.after(() => {
    crowd.view.destroy({ children: true, context: true });
    post.view.destroy({ children: true, context: true, style: true });
  });
  crowd.view.y = -SHOULDER;
  const route = standardRoute();
  const narrow = narrowRoad(270, 20);
  const upright = fitLayout(knockoutScreen(390, 844));
  const realms = new Set<Venue['id']>();
  let shortEyes = 0;
  let tallEyes = 0;
  for (let stop = 0; stop < 36; stop++) {
    const venue = venueAt(route, stop);
    realms.add(venue.id);
    await art.prepareStop(route, stop);
    shortEyes += followRail(crowd, post, venue, narrow, 6);
    tallEyes += followRail(crowd, post, venue, upright, 23);
    art.keepTrip(route, stop);
  }
  assert.equal(realms.size, 24);
  assert.ok(shortEyes > 1000);
  assert.ok(tallEyes > 1000);
});

function followRail(
  crowd: Crowd,
  post: Milepost,
  venue: Venue,
  layout: ReturnType<typeof fitLayout>,
  departureTime: number,
) {
  const [row, faces] = crowd.view.children;
  const [pole, plate] = post.view.children;
  if (!row || !faces || !pole || !plate) assert.fail('Missing stand or post');
  let glances = 0;
  crowd.setRealm(venue.id);
  post.raise(venue.title, 345, 400, venue.level === 8 ? 'duck' : 'stand');
  crowd.rave(3);
  const turns = new Set<number>();
  let scroll = 0;
  for (let frame = -66; frame < 26; frame++) {
    scroll += (Math.max(0, frame / 30) * 700) / 30;
    const time = departureTime + frame / 30;
    if (frame === -61 || frame === -1) crowd.cheer(0);
    crowd.update({
      time,
      dt: 1 / 30,
      phase: ((time * 160) / 60) % 1,
      scroll,
      half: layout.span + 260,
      edge: layout.span + 64,
    });
    post.update(1 / 30, scroll, layout);
    if (frame < -60) continue;
    const centre = row.children.find((seat) => seat.visible && seat.x === 0);
    if (centre) turns.add(centre.rotation);
    const board = plate.getBounds();
    const stem = pole.getBounds();
    for (const eye of faces.children) {
      if (!eye.visible || eye.label !== 'crowd eye') continue;
      const { x, y } = eye.getGlobalPosition();
      assert.ok(
        x < board.minX || x > board.maxX || y > board.maxY,
        venue.title + ' enamel',
      );
      assert.ok(
        x < stem.minX || x > stem.maxX,
        venue.title + ' pole at ' + frame,
      );
      glances++;
    }
  }
  assert.ok(turns.size >= 60, venue.title + ' motion');
  return glances;
}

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
  const paper = await mountPainting(art, venue);
  t.after(() => paper.view.destroy({ children: true, context: true }));
  paper.place(0, 2, 3);
  paper.read(s, [{ type: 'phase', phase: 'clear' }]);
  ambience(show, s);
  paper.place(0, 5.45, 3);
  s.phase = 'travel';
  paper.read(s, [{ type: 'phase', phase: 'travel' }]);
  const face = paper.view.getChildByLabel('dinner shades', true);
  if (!face) assert.fail('No runner');
  for (const layout of [
    fitLayout(knockoutScreen(320, 568)),
    fitLayout(knockoutScreen(568, 320)),
    fitLayout(knockoutScreen(390, 844)),
    fitLayout(knockoutScreen(1280, 720)),
    narrowRoad(270, 20),
    narrowRoad(320, 20),
  ]) {
    const { width } = layout;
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
