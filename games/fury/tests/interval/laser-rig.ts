import assert from 'node:assert/strict';
import type { TestContext } from 'node:test';
import { bitmapTexture } from '../../../../packages/render/src/index';
import { FakeBitmap } from '../../../../packages/testkit/src/index';
import type { SpecialAttack } from '../../src/sim/types/special';
import { specialReach } from '../../src/sim/combat/special';
import { Litter } from '../../src/view/arena/litter';
import { FuryArt } from '../../src/view/art';
import { Company } from '../../src/view/encores/company';
import { laneDepth, laneRise } from '../../src/view/players/runway';
import type { Show } from '../../src/view/show';
import { standsLayout } from '../controls/stand-fixture';

/** Drive the real cast against a resizable lane, including the optional overhead layer. */
export function orbitalBroadcast(t: TestContext, elevated = false) {
  const layer = new Litter().view;
  layer.position.set(175, 218);
  layer.scale.set(0.63);
  const art = new FuryArt();
  const cell = bitmapTexture(new FakeBitmap(144, 144), 'orbital');
  t.mock.method(art, 'get', () => cell);
  t.mock.method(art, 'cutout', () => cell);
  const front = elevated ? layer.addChild(new Litter().view) : undefined;
  const cast = new Company(layer, art, front);
  const sounds: string[] = [];
  const stage = { layout: standsLayout(320, 568), shake() {} };
  const show = {
    stage,
    cues: { play: (cue: string) => sounds.push(cue) },
  } as unknown as Show;
  const blank: SpecialAttack = {
    id: 'orbital',
    atHit: 5,
    caught: [],
    startTick: 0,
  };
  const pose = (time: number, left = 0, right = 0, move = blank) => {
    const reach = specialReach('orbital', time);
    cast.pose(show, move, time, reach, left, right);
    return reach;
  };
  const joint = (name: string, parent = layer) => {
    const found = parent.getChildByLabel(name, true);
    if (!found) throw new Error('Missing ' + name);
    return found;
  };
  t.after(() => {
    layer.destroy({ children: true, context: true });
    cell.destroy(true);
    art.dispose();
  });
  const grounded = (
    lane: ReturnType<typeof joint>,
    side: number,
    reach: number,
  ) => {
    const depth = laneDepth(stage.layout.span, reach);
    const x = side * (reach - depth);
    const y = -laneRise(depth);
    alignedOrbit(
      joint('core', lane).toGlobal({ x: 100, y: 0 }),
      layer.toGlobal({ x, y: y - 34 }),
    );
    alignedOrbit(
      joint('scorch', lane).getGlobalPosition(),
      layer.toGlobal({ x, y }),
    );
  };
  return {
    stage,
    layer,
    cast,
    sounds,
    pose,
    joint,
    art,
    show,
    grounded,
    front,
  };
}

type Point = { x: number; y: number };

/** Compare the two projected attachment points with subpixel tolerance. */
export function alignedOrbit(a: Point, b: Point) {
  assert.ok(Math.abs(a.x - b.x) < 0.001, a.x + ' vs ' + b.x);
  assert.ok(Math.abs(a.y - b.y) < 0.001, a.y + ' vs ' + b.y);
}
