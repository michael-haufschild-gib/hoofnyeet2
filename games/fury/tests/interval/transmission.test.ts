import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { specialReach } from '../../src/sim/combat/special';
import { FORECAST } from '../../src/sim/types/special';
import { Litter } from '../../src/view/arena/litter';
import { FuryArt } from '../../src/view/art';
import { ScorchedEarth } from '../../src/view/encores/transmission';
import { stagePin } from '../../src/view/openers/first/cameo';
import { laneDepth, laneRise } from '../../src/view/players/runway';

function close(a: number, b: number) {
  assert.ok(Math.abs(a - b) < 0.001, a + ' vs ' + b);
}

function sweep(t: TestContext) {
  const track = new Litter().view;
  const art = new FuryArt();
  const side = new ScorchedEarth(art, track);
  t.after(() => {
    track.destroy({ children: true, context: true });
    art.dispose();
  });
  const part = (name: string) => stagePin(track, name);
  const pose = (at: number, span: number, tap = 0) => {
    const d = specialReach('orbital', at);
    const depth = laneDepth(span, d);
    side.ray.view.position.set(at * 18 - 6, -226 - at * 45);
    side.pose(at, d - depth, laneRise(depth), tap, span);
  };
  return { track, part, pose, ray: side.ray };
}

void test('both plasma collars travel down the recoiling lens axis without moving a high catch off its mark', (t) => {
  const { track, part, ray } = sweep(t);
  track.scale.set(-0.62, 0.62);
  track.position.set(180, 250);
  let last = 0;
  for (const at of [0.41, 0.44, 0.47]) {
    const x = 14 - 24 * at;
    const y = -312 + 100 * at;
    ray.view.position.set(x, y);
    ray.aim(at, 310, -47, 1, 1);
    ray.fork(303, -209);
    const caught = part('filament').toGlobal({ x: 100, y: 0 });
    const mark = track.toGlobal({ x: 303, y: -209 });
    close(caught.x, mark.x);
    close(caught.y, mark.y);
    for (const ring of [part('collar'), part('wake')]) {
      const point = part('core').toLocal(ring.getGlobalPosition());
      close(point.y, 0);
      assert.ok(point.x > 0 && point.x < 100);
    }
    const progress = part('collar').x;
    assert.ok(progress > last);
    last = progress;
  }
});

void test('a lane hit before ignition lights its sight without breaking ground ahead of the sweep', (t) => {
  const { part, pose } = sweep(t);
  pose(0.08, 290, 1);
  assert.equal(part('charge').visible, true);
  assert.equal(part('first shock').visible, false);
  assert.equal(part('outer shock').visible, false);
  assert.equal(part('glass').visible, false);
  pose(0.08, 290);
  assert.equal(part('charge').visible, false);
});

void test('the moving scorch lays a continuous seam from the first strike up the bank and never burns beyond the tip', (t) => {
  const { part, pose, track } = sweep(t);
  const start = specialReach('orbital', FORECAST.fire);
  for (const span of [290, 630]) {
    track.scale.x = span === 290 ? -1 : 1;
    for (const time of [0.37, 0.408, 0.46, 0.487, FORECAST.split]) {
      pose(time, span);
      const pieces = part('glass').children.filter((node) => node.visible);
      assert.equal(part('glass').visible, true);
      let end = track.toGlobal({ x: start, y: 0 });
      for (const strip of pieces) {
        close(strip.getGlobalPosition().x, end.x);
        close(strip.getGlobalPosition().y, end.y);
        end = strip.toGlobal({ x: 100, y: 0 });
      }
      const foot = part('scorch').getGlobalPosition();
      close(foot.x, end.x);
      close(foot.y, end.y);
    }
  }
});

void test('the first shock stays planted as the beam races out and the second stays at the bank through recall and resize', (t) => {
  const { pose, part } = sweep(t);
  pose(0.369, 290);
  const first = part('first shock');
  const last = part('outer shock');
  const size = first.width;
  assert.equal(first.visible, true);
  assert.equal(last.visible, false);
  pose(0.463, 290);
  assert.ok(first.width > size);
  close(first.x, specialReach('orbital', FORECAST.fire));
  close(first.y, 0);
  assert.ok(part('scorch').x > first.x + 60);
  pose(0.572, 290);
  assert.equal(last.visible, true);
  const edge = last.x;
  assert.ok(last.y < -30);
  pose(0.793, 290);
  close(last.x, edge);
  assert.ok(part('scorch').x < edge);
  pose(0.793, 630);
  close(last.x, specialReach('orbital', FORECAST.split));
  close(last.y, 0);
  pose(0.99, 630);
  assert.equal(first.visible, false);
  assert.equal(last.visible, false);
  pose(0.02, 290);
  assert.equal(part('glass').visible, false);
  assert.equal(part('outer shock').uid, last.uid);
});

void test('a bright extension keeps one steady core through repeated kicks and a dropped frame at full recoil', (t) => {
  const { pose, part, track } = sweep(t);
  const beam = part('core');
  const collar = part('collar');
  const ground = part('scorch');
  const count = track.children.length;
  const shock = part('outer shock');
  let opacity = 1;
  for (const at of [0.45, 0.48, 0.58, 0.64, 0.68, 0.81]) {
    for (const tap of [1, 0, 0.6]) {
      pose(at, 290, tap);
      assert.equal(beam.alpha, 1);
      assert.equal(collar.alpha, 1);
      assert.equal(ground.alpha, 1);
      assert.equal(part('charge').visible, true);
      if (shock.visible) {
        assert.ok(shock.alpha <= opacity);
        opacity = shock.alpha;
      }
      assert.ok(beam.scale.y >= 0.95);
    }
  }
  assert.equal(track.children.length, count);
  assert.equal(part('collar').uid, collar.uid);
});
