import assert from 'node:assert/strict';
import test from 'node:test';
import { POSE_STRIDE, solveSocket } from '../../../../packages/rig/src/index';
import { furySim } from '../../src/sim/def';
import { STEP } from '../../src/sim/tuning';
import { FuryArt } from '../../src/view/art';
import { ScrapBuck } from '../../src/view/demolition/buck';
import { playButtons } from '../combat/entrants';
import { compiledPony } from '../rigs/compiled-pony';

function sole(buck: ScrapBuck) {
  const socket = new Float64Array(POSE_STRIDE);
  solveSocket(buck.rig, buck.pose, 'hoof', socket);
  return [
    buck.view.x + (socket[4] ?? 0) * buck.view.scale.x,
    buck.view.y + (socket[5] ?? 0),
  ] as const;
}

void test('paired kicks plant independent rear shoes on opposite moving edges then withdraw without reversing the bodies', (t) => {
  const art = new FuryArt();
  const rig = compiledPony();
  const cast = [
    new ScrapBuck(art, rig, -1, 116),
    new ScrapBuck(art, rig, 1, 116),
  ];
  t.after(() => {
    for (const buck of cast) buck.dispose();
    art.dispose();
  });
  const s = furySim.create({ seed: 77 }, []);
  s.phase = 'travel';
  s.stop = 14;
  s.since = STEP - 1.8;
  playButtons(s);
  const round = s.demolition;
  if (!round) assert.fail('missing round');
  for (const buck of cast) buck.draw(s, 116, 64);
  const first = cast.map(sole);
  const hits = playButtons(s, 'L', { key: 'R', held: 'L' });
  for (const event of hits)
    if (event.type === 'kick') for (const buck of cast) buck.kick(s, event);
  const before = structuredClone(s);
  for (let tick = 0; tick <= 6; tick++) {
    if (tick) playButtons(s);
    const x = 110 + tick;
    for (const buck of cast) {
      buck.draw(s, x, 105);
      const [a, b] = sole(buck);
      assert.ok(Math.abs(a - x * buck.view.scale.x) < 3.5);
      assert.ok(Math.abs(b + 105) < 3.5);
    }
    if (!tick) assert.deepEqual(s, before);
  }
  for (let i = 0; i < 85; i++) playButtons(s);
  for (const buck of cast) buck.draw(s, 114, 64);
  assert.deepEqual(
    cast.map((p) => p.view.scale.x),
    [-1, 1],
  );
  for (const [, height] of cast.map(sole)) assert.ok(height > -14);
  for (const [, height] of first) assert.ok(height > -14);
});
