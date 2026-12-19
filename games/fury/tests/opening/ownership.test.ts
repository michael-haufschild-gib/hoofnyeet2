import assert from 'node:assert/strict';
import test from 'node:test';
import { setImmediate } from 'node:timers/promises';
import {
  createBudget,
  createScope,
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

void test('closing the page during launch cancels an unfinished icon and releases completed images before that response arrives', async (t) => {
  const { audio } = await openingRoom(t, 128);
  const page = createScope('page');
  const fetch = globalThis.fetch;
  const held: AbortSignal[] = [];
  let release = () => {};
  const waiting = new Promise<void>((go) => {
    release = go;
  });
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    if (url === '/arcade/gear/honey.webp' && init.signal) {
      held.push(init.signal);
      await waiting;
    }
    return fetch(url, init);
  });
  const kit = prepareFury(audio, { seed: 11 }, undefined, undefined, page);
  await setImmediate();
  const cached = audio.files.cpuBytesOf('image');
  page.dispose();
  const remaining = audio.files.cpuBytesOf('image');
  const cancelled = held.map((signal) => signal.aborted);
  release();
  const outcome = await kit.then(
    ({ art }) => {
      art.dispose();
      return 'ready';
    },
    (error: unknown) => (error instanceof Error ? error.name : 'other'),
  );
  assert.ok(cached > 65536);
  assert.deepEqual(cancelled, [true]);
  assert.deepEqual([remaining, outcome], [0, 'AbortError']);
});
