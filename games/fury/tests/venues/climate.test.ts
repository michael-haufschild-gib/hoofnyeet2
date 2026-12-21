import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { applyFury } from '../../src/sim/def';
import { checkpointOf } from '../../src/sim/fresh';
import { createFury } from '../../src/sim/sim';
import { STEP } from '../../src/sim/tuning';
import { Flyby } from '../../src/view/arena/flyby';
import { Litter } from '../../src/view/arena/litter';
import { CastView } from '../../src/view/cast';
import { billedLead } from '../../src/view/controls/billing';
import { Acts } from '../../src/view/gear/acts';
import { curtainCall } from '../../src/view/headliners/exit';
import { mountPainting, paintingCamera } from '../scenery/workshop';
import type { Show } from '../../src/view/show';
import { bossBout } from '../combat/late-cast';
import { perfectBot, stepOnce } from '../support/fury-bot';
import { letteringCanvas } from '../support/lettering';
import { shaderCanvas } from '../support/shader-canvas';
import { theatre } from '../support/theatre';
import { bossAt, standardRoute } from '../../src/sim/content/realms';
import { venueAt } from '../../src/sim/content/venues';
import {
  BANNER_PILOT,
  costumePath,
  leavingPictures,
  stopArt,
} from '../../src/view/players/program';
import { findPerformer, rehearseOpening } from '../headliners/rehearsal';

const route = standardRoute();
const stop = 25;

void test('Shellac Falls packs both knuckles and the turbine through the crossing on reversed tours too', () => {
  for (const tour of [route, [...route].reverse()]) {
    const index = 24 + tour.indexOf('candy');
    assert.equal(venueAt(tour, index).level, 26);
    for (const set of [stopArt(tour, index), leavingPictures(tour, index)]) {
      assert.equal(set.has(costumePath('orbital')), true);
      assert.equal(set.has(costumePath('millworks')), true);
    }
  }
  assert.equal(stopArt(route, stop + 1).has(costumePath('orbital')), false);
  assert.equal(bossAt(['candy'], 2).actor, 'brenda');
});

void test('continued and repeated visits keep Climate Change while the Sun and the next visiting Baron keep their own roles', (t) => {
  const seed = 11;
  const start = checkpointOf(createFury({ seed }));
  const resume = { ...start, tries: 2, stop: 46 };
  const reversed = [...route].reverse();
  const continued = createFury({ seed, route: reversed, resume });
  assert.equal(billedLead(continued).name, 'CLIMATE CHANGE');
  const retry = createFury({
    seed,
    route: reversed,
    resume: continued.checkpoint,
  });
  assert.equal(billedLead(retry).name, 'CLIMATE CHANGE');
  const finale = createFury({
    seed,
    route: ['candy'],
    resume: { ...start, stop: 2 },
  });
  assert.equal(billedLead(finale).name, 'Brenda & Son');

  shaderCanvas(t);
  const art = theatre(t);
  const field = new Litter().view;
  const cast = new CastView(field, field, art);
  t.after(() => {
    cast.clear();
    field.destroy({ children: true, context: true });
  });
  const { s } = bossBout(stop + 1);
  const guest = s.enemies.find((e) => e.actor === 'sugar');
  if (!guest) throw new Error('Missing returning guest');
  cast.update(s, s.time, 0, 290);
  const body = cast.headliner(guest.uid);
  if (!body) throw new Error('Missing guest puppet');
  assert.equal(body.getChildrenByLabel('climate change').length, 0);
  assert.equal(findPerformer(body, 'apple').children[0]?.renderable, true);
});

void test('both orientations bring out the two smog fists in order while the old shell stays undrawn', (t) => {
  const mount = rehearseOpening(t);
  for (const seed of [11, 5]) {
    const { body, player, play } = mount(stop, seed, 290);
    play(0.31);
    const first = findPerformer(body, 'lead knuckles');
    const other = findPerformer(body, 'rear knuckles');
    assert.equal(first.visible, true);
    assert.equal(other.visible, false);
    assert.equal(findPerformer(body, 'apple').children[0]?.renderable, false);
    play(0.85);
    assert.equal(other.visible, true);
    assert.equal(first.x, player.contact.x);
    assert.equal(first.y, player.contact.y);
    assert.equal(findPerformer(body, 'loaded').visible, true);
  }
});

async function valley(t: TestContext, seed = 11) {
  shaderCanvas(t);
  const { s, host } = bossBout(stop, seed);
  const art = theatre(t, 1368, 912);
  await art.prepareStop(s.route, stop);
  const venue = venueAt(s.route, stop);
  const paper = await mountPainting(art, venue);
  const works = paper.works;
  if (!works || host.path.type !== 'arc')
    throw new Error('No climate entrance');
  const world = new Litter().view;
  const air = new Litter().view;
  const flyby = new Flyby(art, () => 0.74);
  air.addChild(flyby.view);
  const floor = world.addChild(new Litter().view);
  const actors = world.addChild(new Litter().view);
  const cast = new CastView(actors, floor, art);
  const extras = new Acts(world);
  const camera = paintingCamera(paper, world);
  const { fit } = camera;
  const draw = (seconds: number) => {
    cast.update(s, seconds, STEP, camera.span);
    paper.rivals(s, cast.headliner, world, null);
    paper.place(0, seconds, 3);
  };
  fit(320, 568);
  draw(s.time);
  const body = cast.headliner(host.uid);
  if (!body) throw new Error('Missing live principal');
  t.after(() => {
    extras.clear();
    cast.clear();
    air.destroy({ children: true, context: true });
    paper.view.destroy({ children: true, context: true });
    world.destroy({ children: true, context: true });
  });
  const show = {
    cast,
    extras,
    arena: { flyby },
    stage: { scenery: { live: paper } },
  } as unknown as Show;
  return {
    art,
    flyby,
    s,
    host,
    body,
    works,
    paper,
    extras,
    show,
    fit,
    draw,
    arc: host.path,
  };
}

void test('the two chimneys launch their own fists in frame and respond independently to a double kick', async (t) => {
  const { s, host, works, paper, body, draw, arc } = await valley(t);
  assert.equal(billedLead(s).name, 'CLIMATE CHANGE');
  const lead = findPerformer(body, 'lead knuckles');
  const rear = findPerformer(body, 'rear knuckles');
  const left = works.left.mouth;
  const right = works.right.mouth;
  for (const [part, port, p] of [
    [lead, host.side === -1 ? left : right, 0.04201],
    [rear, host.side === -1 ? right : left, 0.32501],
  ] as const) {
    const origin = port.toGlobal({ x: 0, y: 0 });
    draw(arc.at + p * arc.span);
    const now = part.toGlobal({ x: 0, y: 0 });
    assert.ok(Math.hypot(origin.x - now.x, origin.y - now.y) < 0.002);
    assert.ok(now.x > 0 && now.x < 320 && now.y > 80 && now.y < 236);
  }
  paper.kick(-1);
  paper.kick(1);
  draw(arc.at + arc.span * 0.32501 + 0.12);
  for (const shell of [works.left, works.right]) {
    assert.equal(findPerformer(shell.view, 'gasp').visible, true);
    assert.equal(
      shell.view.getChildrenByLabel('soot', true).filter((p) => p.visible)
        .length,
      3,
    );
  }
});

void test('the real glove and planet cels stay inside the crop through the entire launch on phone and landscape', async (t) => {
  const { body, fit, draw, arc } = await valley(t, 5);
  const hands = ['lead knuckles', 'rear knuckles'].map((label) =>
    findPerformer(body, label),
  );
  const face = findPerformer(body, 'storm eye');
  for (const [width, height] of [
    [320, 568],
    [768, 1024],
    [1440, 900],
    [568, 320],
  ] as const) {
    fit(width, height);
    for (let i = 0; i <= 60; i++) {
      draw(arc.at + (arc.span * i) / 60);
      for (const limb of [...hands, face]) {
        if (!limb.visible) continue;
        const part = findPerformer(
          limb,
          limb === face ? 'angry planet' : 'glove',
        );
        const bounds = part.getBounds();
        const margin = Math.min(
          bounds.x,
          width - bounds.x - bounds.width,
          bounds.y,
        );
        assert.ok(margin > 0, limb.label + ' clipped on ' + width + ' at ' + i);
      }
    }
  }
});

void test('a real charged sweep draws back both valves then sends the lead fist toward the correct heel', async (t) => {
  const { s, host, works, paper, body, draw } = await valley(t, 5);
  for (let i = 0; i < 450 && host.path.type !== 'lunge'; i++) stepOnce(s);
  if (host.path.type !== 'lunge') throw new Error('No rush');
  const at = host.at - host.path.span;
  while (s.time < at) stepOnce(s);
  draw(s.time);
  const lead = findPerformer(body, 'lead knuckles');
  const first = lead.toGlobal({ x: 0, y: 0 }).x;
  const x = works.left.mouth.y;
  const y = works.right.mouth.y;
  while (s.time < at + host.path.span * 0.65) stepOnce(s);
  draw(s.time);
  const last = lead.toGlobal({ x: 0, y: 0 }).x;
  assert.ok((first - last) * host.side > 35);
  assert.ok((last - 160) * host.side > 0);
  assert.ok(x > works.left.mouth.y + 2);
  assert.ok(y > works.right.mouth.y + 2);
  assert.equal(
    findPerformer(paper.view, 'greenwashing').parent?.parent?.visible,
    false,
  );
});

function clockOut(scene: Awaited<ReturnType<typeof valley>>) {
  const { s, host, show, draw } = scene;
  let lastFrame = s.time;
  for (let i = 0; i < 2400; i++) {
    if (i % 6 === 0) {
      lastFrame = s.time;
      draw(lastFrame);
    }
    const event = stepOnce(s).find(
      (e) => e.type === 'kill' && e.uid === host.uid,
    );
    if (event?.type === 'kill') {
      curtainCall(show, event, s.time);
      return lastFrame;
    }
    perfectBot(s, (a) => applyFury(s, a));
  }
  assert.fail('The live principal survived');
}

void test('a live defeat sends both hemispheres into the pipes and leaves one readable flag across rotations', async (t) => {
  const scene = await valley(t);
  const { body, paper, works, extras, fit } = scene;
  const lastFrame = clockOut(scene);
  const first = findPerformer(body, 'western hemisphere');
  const second = findPerformer(body, 'eastern hemisphere');
  const arrival = 53 * STEP;
  extras.update(arrival);
  for (const half of [first, second]) {
    assert.ok(half.scale.x >= 0.44 && half.scale.y >= 0.44);
    assert.ok(half.scale.x < 0.9 && half.scale.y < 0.9);
  }
  extras.update(0.47 - arrival);
  const west = first.toGlobal({ x: 0, y: 0 });
  const east = second.toGlobal({ x: 0, y: 0 });
  assert.ok(west.x < 85 && east.x > 235);
  extras.update(0.05);
  assert.equal(body.destroyed, true);
  const flag = findPerformer(works.view, 'greenwashing');
  assert.equal(works.view.getChildrenByLabel('carbon neutral', true).length, 1);
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [768, 1024],
    [1024, 768],
    [932, 430],
  ] as const) {
    const layout = fit(width, height);
    paper.place(0, lastFrame + 0.452, 3);
    assert.ok(flag.toGlobal({ x: 281, y: 24 }).y < layout.lane);
    paper.place(0, lastFrame + 1.4, 3);
    assert.equal(flag.visible, true);
    assert.equal(flag.scale.x, 1);
    for (const x of [0, 281])
      for (const y of [-24, 24]) {
        const corner = flag.toGlobal({ x, y });
        assert.ok(corner.x > 0 && corner.x < width);
        assert.ok(
          corner.y > layout.sky.bout.bottom && corner.y < layout.lane,
          JSON.stringify({
            width,
            height,
            corner,
            bottom: layout.sky.bout.bottom,
            lane: layout.lane,
          }),
        );
      }
    assert.equal(
      works.view.getChildrenByLabel('soot', true).filter((p) => p.visible)
        .length,
      0,
    );
  }
});

void test('a passing ad winds onto the replacement turbine and leaves the pledge clear at the grade', async (t) => {
  letteringCanvas(t);
  const scene = await valley(t);
  const { art, extras, fit, flyby, works, paper } = scene;
  await Promise.all([art.prepareCommon(), art.load(BANNER_PILOT)]);
  const layout = fit(568, 320);
  const death = clockOut(scene);
  flyby.update(7, 7, layout);
  const bill = findPerformer(flyby.view, 'banner');
  const crossing = bill.getBounds();
  assert.ok(crossing.minX < layout.cx && crossing.maxX > layout.cx);
  const reels = () => flyby.view.getChildrenByLabel('spooled ad', true);
  assert.equal(reels().length, 0);
  extras.update(0.51);
  assert.equal(reels().length, 1);
  const coil = findPerformer(flyby.view, 'spooled ad');
  for (let i = 1; i <= 78; i++) {
    const time = i / 30;
    paper.place(0, death + time, 3);
    flyby.update(1 / 30, 7 + time, layout);
    if (i === 34) {
      assert.equal(findPerformer(flyby.view, 'air mail').visible, false);
      assert.equal(findPerformer(works.view, 'greenwashing').visible, true);
    }
  }
  assert.equal(flyby.view.visible, false);
  assert.equal(coil.parent === findPerformer(works.view, 'clean power'), true);
  assert.equal(reels().length, 0);
});
