import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { bossBout } from '../../combat/late-cast';
import { rehearseClimax } from '../../convoy/press-stage';
import { findPerformer } from '../../headliners/rehearsal';

function appearance(t: TestContext, seed: number, span: number) {
  const { s } = bossBout(36, seed);
  const guest = s.enemies.find((e) => e.actor === 'cuckoo');
  if (!guest || guest.path.type !== 'arc')
    assert.fail('Missing Early Bird arrival');
  const stage = rehearseClimax(t, s, span);
  stage.advance(113);
  const body = stage.cast.headliner(guest.uid);
  if (!body) assert.fail('Missing guest');
  const part = (joint: string) => findPerformer(body, joint);
  return { ...stage, part, guest };
}
function excursion(values: number[]) {
  return Math.max(...values) - Math.min(...values);
}

void test('the returning Early Bird on both rails coils its neck and swings the mallet between the first landing and charge at 15 Hz', (t) => {
  const sides = new Set<number>();
  for (const [seed, span] of [
    [42, 418],
    [35, 290],
  ] as const) {
    const { part, guest, advance } = appearance(t, seed, span);
    sides.add(guest.side);
    const clock = part('clock');
    const neck = part('beak');
    const hammer = part('hammer');
    const heights: number[] = [];
    const positions: number[] = [];
    const arcs: number[] = [];
    for (let offset = 0; offset <= 152; offset += 8) {
      if (offset) advance(8);
      const pos = clock.toLocal({ x: 0, y: 0 }, neck);
      heights.push(pos.y);
      positions.push(pos.x);
      const head = clock.toLocal({ x: 62, y: -65 }, hammer);
      arcs.push(head.y);
    }
    assert.ok(excursion(heights) > 24, 'neck hardly leaves the dial');
    assert.ok(excursion(positions) > 24, 'no forward peck');
    assert.ok(excursion(arcs) > 68, 'hammer never lifts above the bells');
    assert.equal(guest.count, 2);
  }
  assert.deepEqual([...sides], [1, -1]);
});

void test('the bird squawks, squints and winds the severed hand on the real key while holding position even after skipped draws', (t) => {
  const { part, advance } = appearance(t, 42, 290);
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
