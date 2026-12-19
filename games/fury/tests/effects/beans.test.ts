import assert from 'node:assert/strict';
import test from 'node:test';
import { createFury } from '../../src/sim/sim';
import { FuryArt } from '../../src/view/art';
import { CastView } from '../../src/view/cast';
import { Litter } from '../../src/view/arena/litter';
import { Gizmos } from '../../src/view/gear/gizmos';
import { laneDepth } from '../../src/view/players/runway';
import type { Theatre } from '../../src/view/supers/weapon';
import { shaderCanvas } from '../support/shader-canvas';
import { ponyRing } from '../rigs/pony-ring';

void test('a bean cloud and its last wisp disperse on death even though the projectile stays in the frozen run', (t) => {
  shaderCanvas(t);
  const art = new FuryArt();
  const backspray = new Litter().view;
  let rolls = 0;
  const on = {
    art,
    gore: { backspray },
    stage: { layout: { span: 290 } },
    roll: () => {
      rolls++;
      return 0;
    },
  } as unknown as Theatre;
  const layer = new Litter().view;
  const effects = new Gizmos(
    on,
    ponyRing(t).pony.outfit,
    new CastView(layer, layer, art),
  );
  t.after(() => {
    effects.clear();
    effects.view.destroy({ children: true });
    layer.destroy({ children: true });
    backspray.destroy({ children: true });
    art.dispose();
  });
  const base = effects.view.children.length;
  const s = createFury({ seed: 1005 });
  s.phase = 'wave';
  s.missiles.push({
    kind: 'gas',
    side: -1,
    d: 235,
    end: 510,
    big: false,
    pierce: 1,
    uid: 46,
    actor: 'sheep',
    chain: 0,
    bounced: true,
  });
  effects.update(s, 1 / 30);
  assert.equal(effects.view.children.length, base);
  assert.deepEqual(
    backspray.children.map((cloud) => cloud.alpha),
    [0.9, 0.55],
  );
  const cloud = backspray.children[0];
  assert.equal(cloud?.x, laneDepth(290, 235) - 235);
  const first = s.missiles[0];
  if (!first) throw new Error('Missing occupied lane');
  s.missiles.push({ ...first, side: 1, uid: 91, d: 209 });
  s.phase = 'dead';
  for (let i = 0; i < 10; i++) effects.update(s, 0);
  assert.equal(backspray.children.length, 3);
  assert.equal(cloud?.parent, backspray);
  assert.equal(effects.view.children.length, base);
  for (let i = 0; i < 18; i++) effects.update(s, 1 / 30);
  assert.equal(effects.view.children.length, base);
  assert.equal(backspray.children.length, 0);
  assert.equal(cloud?.destroyed, true);
  assert.equal(rolls, 1);
  assert.equal(s.missiles[0]?.d, 235);
});
