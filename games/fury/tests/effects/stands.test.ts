import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { bitmapTexture } from '../../../../packages/render/src/index';
import { FakeBitmap } from '../../../../packages/testkit/src/index';
import type { ActorId } from '../../src/sim/content/roster';
import { standardRoute } from '../../src/sim/content/realms';
import { Arena } from '../../src/view/arena/arena';
import { Crowd } from '../../src/view/arena/crowd';
import { SKY_INKS } from '../../src/view/arena/parallax';
import { Props } from '../../src/view/arena/props';
import { FuryArt } from '../../src/view/art';
import type { StageHost } from '../../src/view/stage';
import { knockoutStage } from '../interval/knockout';
import { letteringSurface } from '../support/lettering';

/** White loses the most per channel. Round each blend up to cover 8-bit targets. */
function loss(tint: number, opacity: number, shift: number) {
  return Math.ceil((255 - ((tint >>> shift) & 255)) * opacity);
}

void test('even the thickest cloud over haze costs at most five shades of white and keeps four fifths of edge contrast', () => {
  for (const [id, [cloud, a, haze, b]] of Object.entries(SKY_INKS)) {
    for (const shift of [0, 8, 16]) {
      const dimming = loss(cloud, a, shift) + loss(haze, b, shift);
      assert.ok(dimming <= 5, id + ' loses ' + dimming);
    }
    assert.ok(a > 0 && b > 0, id);
    assert.ok((1 - a) * (1 - b) >= 0.8, id);
  }
});

// The sheep in cell six is centre stage. The one in cell nine is just off camera.
const FRAME = {
  time: 1,
  dt: 0,
  half: 180,
  edge: 130,
  scroll: 599.04,
  phase: 0,
};

function field(t: TestContext) {
  const art = new FuryArt();
  const wool = bitmapTexture(new FakeBitmap(128, 128), 'wool');
  const icing = bitmapTexture(new FakeBitmap(140, 128), 'icing');
  const empty = art.get('/not-loaded.webp');
  t.mock.method(art, 'actor', (id: ActorId) => {
    if (id === 'sheep') return wool;
    if (id === 'donut') return icing;
    return empty;
  });
  const crowd = new Crowd(art);
  crowd.setRealm('farm');
  t.after(() => {
    crowd.view.destroy({ children: true, context: true });
    wool.destroy(true);
    icing.destroy(true);
    art.dispose();
  });
  return { art, crowd, wool, icing };
}

function showing(crowd: Crowd, image: ReturnType<FuryArt['actor']>) {
  return crowd.view.children
    .flatMap((row) => row.children)
    .filter((child) => 'texture' in child && child.texture === image);
}

void test('falling weather launches only the fan under the drop before and during travel', async (t) => {
  letteringSurface(t);
  const { stage, art, host } = await knockoutStage(t, true);
  await art.prepareStop(standardRoute(), 0);
  Object.assign(host.renderer, { generateTexture: () => ({ destroy() {} }) });
  const arena = new Arena(stage, art, host as unknown as StageHost, () => 0.5);
  const { crowd, plague } = arena;
  try {
    const [stands, , , , air] = crowd.view.children;
    if (!stands || !air) throw new Error('Missing stands');
    // Three seats of travel put a different fan under each drop.
    for (const scroll of [0, 299.52]) {
      for (const x of [0, -99.84, 99.84]) {
        crowd.setRealm('farm');
        arena.scroll = scroll;
        const frame = { ...FRAME, scroll, half: 520, edge: 450 };
        crowd.update(frame);
        const seats: Crowd['view']['children'] = stands.children.filter(
          (seat) => seat.visible,
        );
        const target = seats.find(
          (seat) => Math.abs(seat.x * crowd.view.scale.x - x) < 1,
        );
        if (!target) throw new Error('Missing target');
        plague.onLand(x);
        plague.onLand(x);
        assert.deepEqual(
          seats.filter((seat) => !seat.visible).map((seat) => seat.x),
          [target.x],
        );
        const flights: Crowd['view']['children'] = air.children.filter(
          (fan) => fan.visible,
        );
        assert.equal(flights.length, 1);
        const [fan] = flights;
        if (!fan) throw new Error('Missing launch');
        const start = fan.x;
        crowd.update({ ...frame, time: 1.02, dt: 0.02 });
        assert.equal(Math.sign(fan.x - start), x < 0 ? -1 : 1);
      }
    }
  } finally {
    arena.dispose();
  }
});

void test('a smaller stand changing worlds releases the old crowd including a flying sheep and a hidden seat', (t) => {
  const { crowd, wool, icing } = field(t);
  crowd.update(FRAME);
  const row = showing(crowd, wool);
  const fallen = row.find((fan) => Math.abs(fan.x) < 1);
  const edge = row.at(-1);
  if (!fallen || !edge) throw new Error('Missing sheep at middle or edge');
  assert.equal(edge.visible, true);
  assert.equal(crowd.knock(0, 1), true);
  crowd.update({ ...FRAME, half: 85 });
  const fans = showing(crowd, wool);
  assert.equal(edge.visible, false);
  assert.equal(
    fans.some((fan) => fan.parent !== fallen.parent),
    true,
  );
  crowd.setRealm('candy');
  assert.equal(showing(crowd, wool).length, 0);
  assert.equal(crowd.knock(0, -1), false);
  crowd.update({ ...FRAME, half: 85 });
  assert.equal(showing(crowd, icing).filter((fan) => fan.visible).length, 1);
});

void test('the sheep on opposite sides watch Buttercup and only the splashed sheep ducks behind the fence', (t) => {
  const { crowd, wool } = field(t);
  // The two sheep now flank different guests, three seats to either side.
  const frame = { ...FRAME, edge: 220 };
  crowd.update(frame);
  const row = showing(crowd, wool);
  const left = row.find((fan) => fan.x < -240);
  const right = row.find((fan) => fan.x > 120);
  if (!left || !right) throw new Error('The sheep need opposite seats');
  assert.equal(left.renderable && right.renderable, true);
  assert.deepEqual(
    [Math.sign(left.scale.x), Math.sign(right.scale.x)],
    [1, -1],
  );
  const size = left.height;
  crowd.update({ ...frame, phase: 0.6 });
  assert.equal(left.height, size);
  crowd.splash(left.x * 0.78, 0xc81e2e, 0.75);
  crowd.update({ ...frame, dt: 0.12, time: 1.12 });
  assert.equal(left.height < size * 0.75, true);
  assert.equal(right.height > 72, true);
  assert.equal(right.tint, 0xffffff);
  crowd.update({ ...frame, dt: 0.48, time: 1.6 });
  assert.equal(left.height > size * 0.9, true);
  assert.equal(left.tint, 0xd65662);
});

void test('a hidden sheep still takes a hit and is drawn as it flies back across the edge', (t) => {
  const { crowd, wool } = field(t);
  crowd.update(FRAME);
  const outside = showing(crowd, wool).find((fan) => fan.x > 375);
  if (!outside) throw new Error('Missing sheep beyond the right edge');
  assert.equal(outside.renderable, false);
  assert.equal(crowd.knock(outside.x * 0.78, -1), true);
  crowd.update({ ...FRAME, dt: 0.01, time: 1.01 });
  const sheep = showing(crowd, wool).find(
    (fan) => fan.parent !== outside.parent,
  );
  if (!sheep) throw new Error('The sheep never took off');
  assert.equal(sheep.renderable, false);
  crowd.update({ ...FRAME, dt: 0.44, time: 1.45 });
  assert.equal(sheep.renderable, true);
  assert.equal(sheep.x > 0 && sheep.x < 130, true);
  assert.equal(crowd.knock(outside.x * 0.78, -1), false);
});

void test('a harder second splat while ducking pushes the sheep lower without a one-frame jump upright', (t) => {
  const { crowd, wool } = field(t);
  crowd.update(FRAME);
  const sheep = showing(crowd, wool).find((fan) => Math.abs(fan.x) < 1);
  if (!sheep) throw new Error('Missing centre sheep');
  crowd.splash(0, 0xc81e2e, 0.16);
  crowd.update({ ...FRAME, time: 1.09, dt: 0.09 });
  const tucked = sheep.height;
  crowd.splash(0, 0xc81e2e, 0.8);
  crowd.update({ ...FRAME, time: 1.1, dt: 0.01 });
  assert.equal(sheep.height < tucked - 10, true);
});

void test('a second hit after the crowd update shows a recycled flyer immediately and leaves no floating eyes', (t) => {
  const { art, crowd, wool, icing } = field(t);
  t.mock.method(art, 'common', () => icing);
  crowd.update(FRAME);
  const outside = showing(crowd, wool).find((fan) => fan.x > 375);
  if (!outside) throw new Error('Missing distant sheep');
  crowd.knock(outside.x * 0.78, 1);
  crowd.update({ ...FRAME, time: 2.5, dt: 1.5 });
  crowd.splash(0, 0xc81e2e, 0.7);
  crowd.update({ ...FRAME, time: 2.9, dt: 0.4 });
  const eyes = showing(crowd, icing).filter((item) => item.visible);
  assert.equal(eyes.length >= 2, true);
  assert.equal(crowd.knock(0, 1), true);
  const airborne = showing(crowd, wool).find(
    (item) => item.parent !== outside.parent,
  );
  assert.equal(airborne?.renderable, true);
  assert.equal(eyes.filter((eye) => eye.visible).length, eyes.length - 2);
});

void test('rail tiles meet through an impact and span the whole camera margin as the track rolls', (t) => {
  const { art, crowd, icing } = field(t);
  t.mock.method(art, 'rail', () => icing);
  t.mock.method(art, 'actor', () => art.get('/not-loaded.webp'));
  crowd.setRealm('farm');
  const frame = { time: 1, dt: 0, half: 550, edge: 354, scroll: 0, phase: 0 };
  crowd.update(frame);
  crowd.splash(40, 0xff2244, 0.5);
  const rails = () => showing(crowd, icing).filter((tile) => tile.visible);
  crowd.update({ ...frame, dt: 0.04, time: 1.04 });
  const [a, b] = rails();
  if (!a || !b) throw new Error('Missing tile at the fence joint');
  assert.deepEqual([a.x, b.x], [-1024, 0]);
  assert.equal(b.y > a.y, true);
  assert.equal(Math.abs(a.y + a.width * Math.sin(a.skew.y) - b.y) < 0.01, true);
  for (const scroll of [23, 448, 820, 1664, 3653]) {
    crowd.update({ ...frame, scroll });
    const line = rails();
    const first = line[0];
    const last = line.at(-1);
    if (!first || !last) throw new Error('Missing fence');
    const edge = frame.edge / 0.78;
    assert.equal(first.x <= -edge && last.x + last.width >= edge, true);
  }
});

void test('a phone draws only near props but smashing the hidden ones still consumes exactly three rolls each in track order', (t) => {
  const { art, wool } = field(t);
  t.mock.method(art, 'get', () => wool);
  let rolls = 0;
  const props = new Props(art, () => {
    rolls += 1;
    return 0.5;
  });
  t.after(() => props.view.destroy({ children: true }));
  props.setRealm('farm');
  props.update(1, 0, 0, 354);
  const drawn = props.view.children.filter((s) => s.visible && s.renderable);
  assert.deepEqual(
    drawn.map((s) => s.x),
    [-295, 295],
  );
  assert.equal(rolls, 20);
  assert.deepEqual(props.smash(590, 1, 1), [590]);
  assert.equal(rolls, 23);
  props.update(1.1, 0.1, 10, 354);
  assert.deepEqual(props.smash(500, 500, 1), [285, 430, 740, 910]);
  assert.equal(rolls, 35);
  assert.deepEqual(props.smash(500, 500, 1), []);
  assert.equal(rolls, 35);
});

void test('a smash pivots a barrel about its centre without popping and rocks the next prop without breaking it', (t) => {
  const { art, wool, icing } = field(t);
  let picture = wool;
  t.mock.method(art, 'get', () => picture);
  const props = new Props(art, () => 0.5);
  t.after(() => props.view.destroy({ children: true }));
  props.setRealm('farm');
  props.update(0.63, 0, 0, 500);
  const barrel = props.view.children.find((s) => s.x === 295);
  const other = props.view.children.find((s) => s.x === 440);
  if (!barrel || !other) throw new Error('Missing right side props');
  const x = barrel.x + Math.sin(barrel.rotation) * barrel.height * 0.5;
  const y = barrel.y - Math.cos(barrel.rotation) * barrel.height * 0.5;
  assert.deepEqual(props.smash(295, 1, 1), [295]);
  assert.deepEqual([barrel.x, barrel.y, barrel.anchor.y], [x, y, 0.5]);
  props.update(0.79, 0.16, 0, 500);
  assert.equal(barrel.x > x && barrel.y < y, true);
  assert.equal(other.rotation > 0.1, true);
  assert.deepEqual(props.smash(440, 1, 1), [440]);
  picture = icing;
  props.setRealm('candy');
  assert.equal(
    props.view.children.find((s) => s.x === 295),
    barrel,
  );
  assert.deepEqual([barrel.anchor.y, barrel.rotation], [1, 0]);
  assert.equal(
    props.view.children.filter((sprite) => sprite.texture === wool).length,
    0,
  );
});

void test('the opening barrel tips on a later world with the run clock already at 58 seconds', (t) => {
  const { art, wool, icing } = field(t);
  t.mock.method(art, 'get', () => wool);
  t.mock.method(art, 'common', () => icing);
  const props = new Props(art, () => 0.5);
  t.after(() => props.view.destroy({ children: true }));
  props.setRealm('farm');
  props.update(0.63, 0.01, 0, 354);
  const barrel = props.view.children.find((sprite) => sprite.x === 295);
  if (!barrel) throw new Error('Missing barrel');
  const guest = props.view.children.find((sprite) => sprite.texture === icing);
  if (!guest) throw new Error('Missing stowaway');
  assert.equal(guest.visible && guest.x > -295 && guest.x < -200, true);
  const tip = barrel.rotation;
  assert.equal(tip > 0.1, true);
  props.update(58, 0.01, 0, 354);
  assert.equal(guest.visible, false);
  props.setRealm('farm');
  props.update(58.63, 0.01, 0, 354);
  assert.equal(guest.visible, true);
  assert.equal(Math.abs(barrel.rotation - tip) < 0.001, true);
});
