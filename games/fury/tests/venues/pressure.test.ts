import { bookScenery } from '../../src/view/scenery/booking';
import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { standardRoute } from '../../src/sim/content/realms';
import { venueAt } from '../../src/sim/content/venues';
import type { FuryAction } from '../../src/sim/def';
import { venuePainting } from '../../src/view/players/program';
import { Painting } from '../../src/view/scenery/painting';
import { playButtons } from '../combat/entrants';
import { bossBout } from '../combat/late-cast';
import { rehearseClimax } from '../convoy/press-stage';
import { findPerformer } from '../headliners/rehearsal';
import { hangPainting } from '../scenery/workshop';
import { perfectBot } from '../support/fury-bot';
import { shaderCanvas } from '../support/shader-canvas';
import { theatre } from '../support/theatre';

type Taps = Partial<Record<number, 'L' | 'R' | 'both'>>;

// Both actual rounds share the first reload after three joint charges.
// The spare kick at 460 draws Sheepish early. Otherwise Cod stops Sugar
// on +775 before either projectile can be hit.
function reload(orb: number, lock: number, rescue?: 'L' | 'R', mirror = false) {
  const sugar = mirror ? 'L' : 'R';
  const rent = mirror ? 'R' : 'L';
  const plan: Taps = {
    224: sugar,
    271: rent,
    414: 'both',
    460: sugar,
    521: 'both',
    629: 'both',
    [orb]: sugar,
    [lock]: rent,
  };
  if (rescue) plan[915] = rescue;
  return plan;
}

async function plant(t: TestContext, stop = 121) {
  shaderCanvas(t);
  const art = theatre(t, 1368, 912);
  await art.prepareStop(standardRoute(), stop);
  const venue = venueAt(standardRoute(), stop);
  await bookScenery(venue.level);
  return (plan: Taps, cadence = 8, seed = 11) => {
    const { s } = bossBout(stop, seed);
    const start = s.step;
    const paper = new Painting(art.get(venuePainting(venue)), art, venue, 0);
    const fit = hangPainting(t, paper);
    const works = paper.works;
    if (!works) throw new Error('Missing chimneys');
    const wounds: number[] = [];
    const returns: number[] = [];
    const paint = (tier: 0 | 3 = 3) => {
      paper.rivals(s, () => null, paper.view, null);
      paper.place(0, s.time, tier);
    };
    const at = (tick: number) => {
      while (s.step < start + tick) {
        const i = s.step - start + 1;
        const tap = plan[i];
        const events =
          tap === 'both'
            ? playButtons(s, 'L', 'R')
            : tap
              ? playButtons(s, tap)
              : playButtons(s);
        paper.read(s, events);
        for (const ev of events) {
          if (ev.type === 'hurt') wounds.push(i * ev.side);
          if (ev.type === 'hit' && ev.returned) returns.push(i * ev.side);
        }
        if (i % cadence === 0 || i === tick) paint();
      }
    };
    const { left, right } = works;
    const jaws = () =>
      [left, right].map(
        (stack) => findPerformer(stack.view, 'upper dentures').visible,
      );
    return { s, at, paper, works, fit, paint, jaws, wounds, returns };
  };
}

void test('Rent charges bare while Sugar’s first orb comes back, then both valves rearm', async (t) => {
  const duet = await plant(t);
  const pair = duet({ 224: 'R', 271: 'L' });
  pair.at(216);
  assert.deepEqual(pair.jaws(), [true, false]);
  pair.at(260);
  assert.deepEqual(pair.returns, [224]);
  assert.deepEqual(pair.jaws(), [true, false]);
  pair.at(288);
  assert.deepEqual(pair.jaws(), [false, false]);
  pair.at(330);
  assert.deepEqual(pair.jaws(), [true, true]);
  assert.deepEqual(pair.wounds, []);
});

void test('breaking the lock leaves Rent driving the left piston while a real return vents it', async (t) => {
  const duet = await plant(t);
  for (const stride of [4, 8]) {
    const live = duet(reload(827, 847), stride);
    const safe = duet(reload(827, 862), stride);
    for (const pair of [live, safe]) pair.at(903);
    const reach = (pair: typeof live) =>
      pair.works.left.mouth.getGlobalPosition().x;
    assert.ok(
      reach(live) > reach(safe) + 15,
      reach(live) + ' vs ' + reach(safe),
    );
    assert.deepEqual(live.jaws(), [true, false]);
    assert.deepEqual(safe.jaws(), [false, false]);
    assert.deepEqual(live.returns, [224, 827]);
    assert.deepEqual(safe.returns, [224, 827, -862]);
    // The clean tape books its next real pair at +923.
    safe.at(927);
    assert.deepEqual(safe.jaws(), [true, true]);
    for (const pair of [live, safe]) pair.at(952);
    assert.deepEqual(live.wounds, [-949]);
    assert.deepEqual(safe.wounds, []);
  }
});

void test('either side can rescue the live lane after the other return without venting both stacks', async (t) => {
  const duet = await plant(t);
  const left = duet(reload(827, 847, 'L'));
  const right = duet(reload(810, 862, 'R'));
  const missed = duet(reload(810, 862));
  for (const pair of [left, right, missed]) {
    pair.at(823);
    assert.deepEqual(pair.jaws(), [true, true]);
    pair.at(911);
    assert.deepEqual(pair.jaws(), [pair === left, pair !== left]);
    pair.at(927);
    assert.deepEqual(pair.jaws(), [false, pair === missed]);
    pair.at(952);
  }
  assert.deepEqual(left.wounds, []);
  assert.deepEqual(right.wounds, []);
  assert.deepEqual(missed.wounds, [949]);
});

void test('a reversed duet raises Rent’s grate without crushing its metal and keeps the bite above the lane through rotation', async (t) => {
  const duet = await plant(t);
  const pair = duet(reload(827, 847, undefined, true), 4, 2);
  const { right } = pair.works;
  const lid = findPerformer(right.view, 'grate');
  const top = findPerformer(right.view, 'upper dentures');
  const tongue = findPerformer(right.view, 'boiler tongue');
  const thickness = () => {
    const mat = lid.getGlobalTransform();
    return Math.hypot(mat.c, mat.d);
  };
  pair.at(799);
  const cold = thickness();
  pair.at(815);
  assert.ok(Math.abs(thickness() - cold) < 0.0001);
  pair.at(823);
  const tablet = pair.fit(768, 1024);
  pair.paint();
  assert.ok(lid.getBounds().minY > tablet.board.bottom);
  pair.at(847);
  assert.deepEqual(pair.jaws(), [false, true]);
  const open = top.y;
  pair.at(891);
  assert.ok(top.y > open + 8);
  pair.at(911);
  assert.ok(top.y < open);
  for (const [w, h] of [
    [320, 480],
    [568, 320],
    [390, 844],
    [1280, 720],
  ] as const) {
    const { board, lane, cx } = pair.fit(w, h);
    pair.paint(0);
    const p = tongue.getGlobalPosition();
    pair.paint();
    assert.deepEqual(tongue.getGlobalPosition(), p);
    const roof = lid.getBounds();
    assert.ok(
      roof.minY > (board.split ? 0 : board.bottom),
      w + ' at ' + roof.minY,
    );
    assert.ok(top.getBounds().width > 33);
    assert.ok(tongue.getBounds().minX > cx && roof.maxX < w);
    assert.ok(tongue.getBounds().maxY < lane);
  }
  pair.at(952);
  assert.deepEqual(pair.wounds, [949]);
});

void test('level 26 keeps its paired steam recoil without giving the visiting collector dentures', async (t) => {
  const run = await plant(t, 25);
  const rush = run({ 230: 'L', 283: 'R' });
  const safe = run({ 245: 'L', 283: 'R' });
  for (const pair of [rush, safe]) {
    pair.at(244);
    const peak = pair.works.left.mouth.y;
    assert.deepEqual(pair.jaws(), [false, false]);
    pair.at(300);
    assert.deepEqual(pair.jaws(), [false, false]);
    assert.ok(pair.works.left.mouth.y < peak - 12);
    pair.at(340);
  }
  assert.deepEqual(rush.wounds, [-332]);
  assert.deepEqual(safe.wounds, []);
});

void test('both charged flues reach past the corner heckles and leave a gap over Buttercup', async (t) => {
  const duet = await plant(t);
  const live = duet(reload(810, 847));
  const { left, right } = live.works;
  for (const beat of [903, 927, 947]) {
    live.at(beat);
    assert.deepEqual(live.jaws(), [true, true]);
    for (const [w, h] of [
      [320, 568],
      [854, 480],
      [568, 320],
    ] as const) {
      const { cx, board } = live.fit(w, h);
      live.paint();
      for (const stack of [left, right]) {
        const sign = stack === left ? -1 : 1;
        const teeth = findPerformer(stack.view, 'upper dentures');
        const tongue = findPerformer(stack.view, 'boiler tongue');
        const x = (teeth.getGlobalPosition().x - cx) * sign;
        assert.ok(x < w * (board.split ? 0.06 : 0.145), w + ' at ' + x);
        const tip = tongue.getBounds();
        assert.ok(sign === -1 ? tip.maxX < cx - 4 : tip.minX > cx + 4);
        for (const puff of stack.mouth.getChildrenByLabel('soot')) {
          if (puff.visible && puff.alpha > 0.5)
            assert.ok((puff.getGlobalPosition().x - cx) * sign > 0);
        }
      }
    }
  }
});

void test('both real knockout orders keep the surviving valve live but only Climate Change releases the windmill', async (t) => {
  const duet = await plant(t);
  for (const climateFirst of [true, false]) {
    const { s, works, paper, jaws } = duet({});
    const ring = rehearseClimax(t, s, 290);
    Object.assign(ring.show.stage.scenery, { live: paper });
    const mill = findPerformer(works.view, 'carbon offset');
    const flag = findPerformer(mill, 'greenwashing');
    const place = () => {
      paper.rivals(s, ring.cast.headliner, ring.show.stage.world, null);
      paper.place(0, s.time, 3);
    };
    const exits = [];
    let first = 0;
    let witnessed = false;
    for (let n = 1; n < 7200 && s.phase === 'boss'; n++) {
      const taps: FuryAction[] = [];
      if (climateFirst) perfectBot(s, (button) => taps.push(button));
      else if (n % 10 === 1) taps.push(n % 20 === 1 ? 'L' : 'R');
      const events = playButtons(s, ...taps);
      for (const ev of events) {
        if (ev.type !== 'kill' || ev.kind !== 'boss') continue;
        first ||= n;
        exits.push(ev.actor);
      }
      ring.dispatch(events);
      paper.read(s, events);
      if (n % 8 !== 0 && exits.length < 2) continue;
      ring.draw();
      place();
      if (exits.length !== 1 || n < first + 130 || !jaws().includes(true))
        continue;
      assert.deepEqual(jaws(), [climateFirst, !climateFirst]);
      assert.equal(mill.visible, climateFirst);
      assert.equal(ring.pressSights.length, 0);
      witnessed = true;
    }
    assert.deepEqual(
      exits,
      climateFirst ? ['sugar', 'rent'] : ['rent', 'sugar'],
    );
    assert.equal(witnessed, true);
    assert.equal(ring.pressSights.length, 1);
    for (let i = 0; i < 20; i++) {
      ring.advance(8);
      place();
    }
    assert.deepEqual(jaws(), [false, false]);
    assert.equal(mill.visible, true);
    assert.equal(flag.scale.x, 1);
    assert.equal(mill.getChildrenByLabel('carbon neutral', true).length, 1);
  }
});

void test('an eruption under a surviving rush throws the lid from its open jaw without jumping back to the pipe', async (t) => {
  const duet = await plant(t);
  const live = duet(reload(827, 847));
  const grate = findPerformer(live.works.left.view, 'grate');
  live.at(903);
  const launch = grate.getGlobalPosition();
  const angle = grate.rotation;
  live.works.erupt();
  live.paint();
  assert.deepEqual(grate.getGlobalPosition(), launch);
  assert.equal(grate.rotation, angle);
  live.at(915);
  assert.ok(grate.getGlobalPosition().y < launch.y - 6);
  assert.ok(grate.rotation > angle + 1);
  const before = grate.getGlobalPosition();
  live.at(947);
  const over = grate.getGlobalPosition();
  live.at(955);
  const after = grate.getGlobalPosition();
  assert.ok(over.x < before.x);
  assert.ok(over.x - after.x > 5 && over.x - after.x < 15);
  assert.deepEqual(live.jaws(), [true, false]);
  live.at(963);
  assert.deepEqual(live.jaws(), [false, false]);
  live.at(991);
  assert.equal(grate.visible, false);
});
