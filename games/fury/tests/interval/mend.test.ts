import assert from 'node:assert/strict';
import test from 'node:test';
import { Acts } from '../../src/view/gear/acts';
import { stageMend } from '../../src/view/gear/procs';
import type { Show } from '../../src/view/show';
import { knockoutStage } from './knockout';

void test('the crab stitches from behind approaching fighters while the needle stays in front through the last stitch', async (t) => {
  const { stage, art } = await knockoutStage(t, false);
  await art.load('/arcade/kit-surgery.webp');
  const extras = new Acts(stage.fx);
  const machinery = new Acts(stage.decor);
  const cues: string[] = [];
  const show = {
    stage,
    art,
    extras,
    machinery,
    roll: () => 0.1,
    cues: { play: (id: string) => cues.push(id) },
    popups: { show: (text: string) => cues.push(text) },
  } as unknown as Show;
  stageMend(show);
  const crab = stage.decor.children.at(-1);
  const needle = stage.fx.children.at(-1);
  assert.deepEqual(
    [crab?.x, crab?.y, needle?.x, needle?.alpha],
    [-84, 40, -40, 0],
  );
  const tick = (dt: number) => {
    extras.update(dt);
    machinery.update(dt);
  };
  tick(0.4);
  assert.deepEqual([crab?.y, needle?.alpha], [-46, 1]);
  const x = needle?.x;
  tick(0);
  assert.equal(needle?.x, x);
  tick(0.7);
  assert.notEqual(needle?.x, x);
  assert.deepEqual([crab?.destroyed, needle?.destroyed], [false, false]);
  tick(0.1);
  assert.deepEqual([crab?.destroyed, needle?.destroyed], [true, true]);
  assert.deepEqual(cues, ['STITCHED UP', 'mend']);
});
