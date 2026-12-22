import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { standsLayout } from '../../controls/stand-fixture';
import { bossBout } from '../../combat/late-cast';
import { rehearseClimax } from '../../convoy/press-stage';
import { findPerformer } from '../../headliners/rehearsal';

function appearance(
  t: TestContext,
  seed: number,
  width: number,
  height: number,
) {
  const layout = standsLayout(width, height);
  const { s } = bossBout(36, seed);
  const guest = s.enemies.find((e) => e.actor === 'cuckoo');
  if (!guest || guest.path.type !== 'arc')
    assert.fail('Missing Early Bird arrival');
  const stage = rehearseClimax(t, s, layout.span);
  stage.show.stage.layout = layout;
  stage.advance(113);
  const body = stage.cast.headliner(guest.uid);
  if (!body) assert.fail('Missing guest');
  const part = (joint: string) => findPerformer(body, joint);
  return { ...stage, part, guest, layout };
}
function excursion(values: number[]) {
  return Math.max(...values) - Math.min(...values);
}

// Keep the painted head and mallet on the phone as well as moving relative to the dial.
function screenY(
  joint: ReturnType<typeof findPerformer>,
  cell: string,
  layout: ReturnType<typeof standsLayout>,
  x: number,
  y: number,
) {
  const sprite = findPerformer(joint, cell);
  for (let node: typeof sprite | null = sprite; node; node = node.parent)
    assert.equal(node.isRenderable, true, joint.label);
  assert.ok(sprite.getGlobalAlpha() > 0.5, joint.label);
  const tip = joint.toGlobal({ x, y });
  const height = layout.ground + tip.y * layout.zoom;
  assert.ok(
    Math.abs(tip.x) < layout.span &&
      height > layout.board.bout.statusY &&
      height < layout.ground,
    joint.label,
  );
  return height;
}

void test('the returning Early Bird on both rails coils its neck and swings the mallet into the wheel charge at 15 Hz', (t) => {
  const sides = new Set<number>();
  for (const [seed, width, height] of [
    [42, 568, 320],
    [35, 320, 568],
    [42, 320, 568],
    [35, 568, 320],
  ] as const) {
    const { part, guest, advance, layout } = appearance(t, seed, width, height);
    sides.add(guest.side);
    const clock = part('clock');
    const neck = part('beak');
    const hammer = part('hammer');
    const heights: number[] = [];
    const positions: number[] = [];
    const arcs: number[] = [];
    const pecks: number[] = [];
    const swings: number[] = [];
    assert.equal(guest.path.type, 'hold');
    for (let offset = 0; offset <= 152; offset += 8) {
      if (offset) advance(8);
      const pos = clock.toLocal({ x: 0, y: 0 }, neck);
      heights.push(pos.y);
      positions.push(pos.x);
      const head = clock.toLocal({ x: 62, y: -65 }, hammer);
      arcs.push(head.y);
      pecks.push(screenY(neck, '1', layout, 0, 0));
      swings.push(screenY(hammer, '5', layout, 62, -65));
    }
    assert.ok(excursion(heights) > 24, 'neck hardly leaves the dial');
    assert.ok(excursion(positions) > 24, 'no forward peck');
    assert.ok(excursion(arcs) > 68, 'hammer never lifts above the bells');
    assert.ok(excursion(pecks) > 20 && excursion(swings) > 44);
    assert.equal(guest.bout?.move, 'steal');
    assert.equal(part('stolen wheel').visible, true);
    assert.equal(part('loaded').visible, false);
    assert.equal(guest.count, 1);
    assert.equal(guest.path.type, 'lunge');
    assert.ok(guest.d < 160);
  }
  assert.deepEqual([...sides], [1, -1]);
});

void test('the bird squawks, squints and winds the severed hand on the real key while holding position even after skipped draws', (t) => {
  const { part, advance } = appearance(t, 42, 320, 568);
  const head = part('beak');
  const jaw = part('lower bill');
  const eye = part('cuckoo eye');
  const pupil = part('cuckoo pupil');
  const winder = part('lost remote');
  const clock = part('clock');
  const open: number[] = [];
  const blink: number[] = [];
  const looks: number[] = [];
  const turns: number[] = [];
  const count = head.children.length;
  for (let i = 0; i < 19; i++) {
    advance(8);
    open.push(jaw.rotation);
    blink.push(eye.scale.y);
    looks.push(pupil.x);
    turns.push(winder.rotation);
    const pin = clock.toLocal({ x: 0, y: 0 }, winder);
    assert.ok(
      Math.abs(pin.x + 56) < 0.01 && Math.abs(pin.y - 6) < 0.01,
      'arm slipped off winding key',
    );
    assert.equal(head.children.length, count);
  }
  assert.ok(excursion(open) > 0.82, 'bill stays open');
  assert.ok(
    Math.min(...blink) < 0.35 && Math.max(...blink) > 0.92,
    'staring eye',
  );
  assert.ok(excursion(looks) > 8, 'pupil never checks the weapon');
  assert.ok(excursion(turns) > 1.15, 'winder just hangs there');
});
