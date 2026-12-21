import assert from 'node:assert/strict';
import type { TestContext } from 'node:test';
import { FakeRenderHost } from '../../../../packages/testkit/src/index';
import { createFury } from '../../src/sim/sim';
import { Litter } from '../../src/view/arena/litter';
import { FuryStage, type StageHost } from '../../src/view/stage';
import { shaderCanvas } from '../support/shader-canvas';
import { theatre } from '../support/theatre';

/** A Fury screen without device insets, including the two small phone orientations. */
export function knockoutScreen(width: number, height: number) {
  return {
    width,
    height,
    dpr: 2,
    safe: { left: 0, top: 0, bottom: 0, right: 0 },
  };
}

/** Load the real victory effects and verify their disposal even after a failed assertion. */
export async function knockoutStage(t: TestContext, cold: boolean) {
  shaderCanvas(t);
  const art = theatre(t);
  await art.prepareCommon(cold ? createFury({ seed: 11 }) : undefined);
  const screen = knockoutScreen(320, 568);
  const host = Object.assign(new FakeRenderHost(), {
    stage: new Litter().view,
    renderer: { background: {}, screen, resolution: screen.dpr },
  });
  const stage = new FuryStage(host as unknown as StageHost, screen, art);
  const find = (name: string) => {
    const found = stage.fight.getChildByLabel(name, true);
    if (!found) throw new Error('No ' + name);
    return found;
  };
  const paper = find('torn-sky');
  t.after(() => {
    if (!stage.fight.destroyed) stage.dispose();
    host.dispose();
    host.stage.destroy({ children: true });
    assert.equal(paper.destroyed, true);
  });
  return { stage, paper, find, art, host };
}
