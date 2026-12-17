import assert from 'node:assert/strict';
import test from 'node:test';
import { Container } from 'pixi.js';
import { Acts } from '../src/index.ts';
import './support/gl.ts';

const HZ = 120;

void test('an act poses at 0 at once, then at its share of its span by ticks; the first frame past the end calls done once and destroys its view', () => {
  const layer = new Container();
  const acts = new Acts(layer);
  const view = new Container();
  const poses: number[] = [];
  let done = 0;
  acts.play(
    240,
    0.5,
    view,
    (k) => poses.push(k),
    () => (done += 1),
  );
  assert.deepEqual([poses, layer.children], [[0], [view]]);
  acts.frame({ tick: 270, alpha: 0, hz: HZ });
  acts.frame({ tick: 299, alpha: 0.5, hz: HZ });
  acts.frame({ tick: 300, alpha: 0, hz: HZ });
  assert.deepEqual(poses, [0, 0.5, 59.5 / 60]);
  assert.deepEqual(
    [done, acts.count, view.destroyed, layer.children.length],
    [1, 0, true, 0],
  );
  acts.frame({ tick: 400, alpha: 0, hz: HZ });
  assert.equal(done, 1);
});

void test('an act is posed by tick and alpha alone: frames at 30, 60 and 144 Hz over the same ticks pose it the same at the same tick', () => {
  const at = (frameHz: number) => {
    const acts = new Acts(new Container());
    const poses = new Map<number, number>();
    let tick = 0;
    acts.play(0, 1, new Container(), (k) => poses.set(tick, k));
    for (let ms = 0; ms <= 600; ms += 1000 / frameHz) {
      const exact = (ms / 1000) * HZ;
      tick = Math.floor(exact);
      acts.frame({ tick, alpha: 0, hz: HZ });
    }
    return poses;
  };
  const slow = at(30);
  const fast = at(144);
  for (const [tick, k] of at(60))
    if (slow.has(tick) && fast.has(tick))
      assert.deepEqual([slow.get(tick), fast.get(tick)], [k, k]);
  assert.equal(at(60).get(60), 0.5);
});

void test('an act played from the pose of another is posed in the same frame and later finished, and one played from done plays on', () => {
  const layer = new Container();
  const acts = new Acts(layer);
  const spark = new Container();
  const echo = new Container();
  const sparkPoses: number[] = [];
  let played = false;
  acts.play(
    0,
    1,
    new Container(),
    (k) => {
      if (k === 0 || played) return;
      played = true;
      acts.play(60, 0.5, spark, (s) => sparkPoses.push(s));
    },
    () => acts.play(120, 1, echo, () => undefined),
  );
  acts.frame({ tick: 60, alpha: 0, hz: HZ });
  assert.deepEqual([acts.count, sparkPoses], [2, [0, 0]]);
  acts.frame({ tick: 90, alpha: 0, hz: HZ });
  assert.deepEqual(sparkPoses, [0, 0, 0.5]);
  acts.frame({ tick: 120, alpha: 0, hz: HZ });
  assert.deepEqual(
    [acts.count, spark.destroyed, layer.children],
    [1, true, [echo]],
  );
});

void test('clear() destroys every act without calling done; a span of 0 or less is refused', () => {
  const acts = new Acts(new Container());
  const view = new Container();
  let done = 0;
  acts.play(
    0,
    1,
    view,
    () => undefined,
    () => (done += 1),
  );
  acts.clear();
  assert.deepEqual([acts.count, view.destroyed, done], [0, true, 0]);
  assert.throws(
    () => acts.play(0, 0, new Container(), () => undefined),
    /\[AGENT FIX\]: an act lasts more than 0 seconds, not 0/,
  );
});
