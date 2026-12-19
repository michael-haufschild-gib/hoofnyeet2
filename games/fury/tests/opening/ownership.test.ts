import assert from 'node:assert/strict';
import test from 'node:test';
import { setImmediate } from 'node:timers/promises';
import {
  createBudget,
  DEVICE_BUDGETS,
} from '../../../../packages/core/src/index';
import { assembleHost } from '../../../../packages/host/src/index';
import {
  FakePlatform,
  FakeRenderHost,
} from '../../../../packages/testkit/src/index';
import { FURY_CATALOG, prepareFury, startFury } from '../../src/game';
import { openingRoom } from './sound-room';

for (const quit of ['immediately', 'after GPU failure']) {
  void test(`leaving a prepared run ${quit} frees its stage and music exactly once before a presenter exists`, async (t) => {
    const { audio, engine, held } = await openingRoom(t, 128);
    const budget = createBudget(DEVICE_BUDGETS.mobile);
    const render = new FakeRenderHost({ budget });
    const platform = new FakePlatform({ deviceClass: 'mobile' });
    const host = assembleHost({
      platform,
      render,
      audio: engine,
      loader: audio.files,
      catalog: FURY_CATALOG,
      budget,
      wallMs: () => 0,
    });
    t.after(() => host.dispose());
    const options = { seed: 11, tutorial: true };
    const prepare = () =>
      prepareFury(audio, options, (_texture, url, files) => {
        files.bitmap(url)?.close();
      });
    const kit = await prepare();
    const dispose = t.mock.method(kit.art, 'dispose');
    const release = t.mock.method(audio, 'pin');
    if (quit === 'after GPU failure') render.lose();
    const run = startFury(host, options, kit, null, 'performance');
    if (quit === 'after GPU failure') {
      await setImmediate();
      assert.equal(run.status.get().kind, 'failed');
    }
    assert.equal(kit.session, null);
    assert.deepEqual(held('farm', 'boss-act1'), ['farm', 'boss-act1']);
    run.dispose();
    run.dispose();
    render.restore();
    await setImmediate();
    assert.equal(dispose.mock.callCount(), 1);
    assert.deepEqual(
      release.mock.calls.map((call) => call.arguments),
      [[[]]],
    );
    assert.deepEqual(held('farm', 'boss-act1'), []);
    assert.equal(audio.files.cpuBytesOf('image'), 0);
    const next = await prepare();
    assert.equal(next.art.ready('/art/sprites/torso.webp'), true);
    startFury(host, options, next, null, 'performance').dispose();
    assert.equal(dispose.mock.callCount(), 1);
    assert.equal(audio.files.cpuBytesOf('image'), 0);
  });
}
