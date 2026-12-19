import assert from 'node:assert/strict';
import test from 'node:test';
import {
  FakePlatform,
  FakeRenderHost,
} from '../../../../packages/testkit/src/index';
import { FuryCues } from '../../src/audio/player';
import { FurySession } from '../../src/session';
import { createFury } from '../../src/sim/sim';
import { Litter } from '../../src/view/arena/litter';
import { prepareFury } from '../../src/view/context';
import type { StageHost } from '../../src/view/stage';
import { openingRoom } from './sound-room';

void test('a failed first pose leaves no stage or renderer listener after the level ends', async (t) => {
  const { audio } = await openingRoom(t, 128);
  const options = { seed: 11 };
  const kit = await prepareFury(audio, options);
  const cues = new FuryCues({ play() {} }, audio);
  const root = new Litter().view;
  const renderer = { background: { color: 0 } };
  const render = Object.assign(new FakeRenderHost(), { stage: root, renderer });
  const host = render as unknown as StageHost;
  const platform = new FakePlatform();
  const size = platform.viewport.get();
  const s = createFury(options);
  t.mock.method(kit.art, 'common', () => {
    throw new Error('Pose unavailable');
  });
  try {
    assert.throws(
      () => new FurySession(host, size, { ...kit, cues }, s),
      /Pose unavailable/,
    );
    assert.equal(root.children.length, 3);
    render.scope('level').dispose();
    assert.equal(root.children.length, 0);
    renderer.background.color = 0;
    render.lose();
    render.recreate();
    assert.equal(renderer.background.color, 0);
  } finally {
    kit.art.dispose();
    render.dispose();
    platform.dispose();
  }
});
