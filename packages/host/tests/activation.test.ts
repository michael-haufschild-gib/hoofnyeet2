import assert from 'node:assert/strict';
import test from 'node:test';
import { PreparedHost, openBoot } from '../src/index.ts';
import { game, rigDevices, settled } from './support/rig.ts';

function waiting<T>() {
  const send: { value?: (v: T) => void } = {};
  const task = new Promise<T>((done) => {
    send.value = done;
  });
  return {
    task,
    finish(v: T) {
      send.value?.(v);
    },
  };
}

function setup() {
  const { devices, render, context, platform } = rigDevices();
  const boot = openBoot(platform.kv, devices.wallMs());
  const renderer = waiting<typeof render | 'unsupported'>();
  const imports = waiting<() => typeof renderer.task>();
  const attached = waiting<boolean>();
  let loads = 0;
  const page = new PreparedHost(devices, boot, () => {
    loads++;
    return imports.task;
  });
  const arrive = () =>
    imports.finish(() => {
      attached.finish(true);
      return renderer.task;
    });
  return {
    loader: devices.loader,
    page,
    platform,
    context,
    renderer,
    render,
    arrive,
    attached,
    loads: () => loads,
  };
}

void test('a title gesture unlocks the same audio device used by both simultaneous requests for play', async () => {
  const t = setup();
  assert.equal(t.loads(), 0);
  assert.equal(
    t.page.loader === t.loader,
    true,
    'the title and the arena use the same asset loader',
  );
  assert.equal(t.page.current.get(), null);
  t.context.gesture(() => t.platform.input.gesture('touchend'));
  assert.equal(t.context.resumeCalls, 1);
  const click = t.page.activate();
  const warm = t.page.activate();
  assert.equal(click, warm);
  t.arrive();
  t.renderer.finish(t.render);
  const host = await click;
  if (host === 'unsupported') throw new Error('the fake renderer is usable');
  assert.equal(t.loads(), 1);
  assert.equal(host, t.page.current.get());
  assert.equal(host.audio, t.page.audio);
  assert.equal(host.platform, t.platform);
  const run = host.start(game(), { seed: 7, level: 1 });
  await settled(run);
  assert.equal(run.status.get().kind, 'running');
  t.page.dispose();
  t.page.dispose();
  assert.equal(t.platform.disposals, 1);
  assert.equal(run.status.get().kind, 'disposed');
  assert.equal(t.render.state, 'disposed');
});

void test('closing a title during its module request cannot allocate a renderer on the released page', async () => {
  const t = setup();
  const attempt = t.page.activate();
  t.page.dispose();
  t.arrive();
  t.renderer.finish(t.render);
  await assert.rejects(attempt, /disposed/);
  await assert.rejects(t.page.activate(), /disposed/);
  assert.equal(t.render.state, 'ready');
  assert.equal(t.page.audio.device.state, 'closed');
  assert.equal(t.platform.disposals, 1);
  t.render.dispose();
});

void test('closing a page during WebGL setup disposes the late renderer without publishing it', async () => {
  const t = setup();
  const attempt = t.page.activate();
  t.arrive();
  await t.attached.task;
  t.page.dispose();
  t.renderer.finish(t.render);
  await assert.rejects(attempt, /disposed/);
  assert.equal(t.page.current.get(), null);
  assert.equal(t.render.state, 'disposed');
  assert.equal(t.platform.disposals, 1);
});

void test('a missed renderer download can retry on the same unlocked device and only one boot', async () => {
  const { devices, render, platform, context } = rigDevices();
  const boot = openBoot(platform.kv, devices.wallMs());
  let attempts = 0;
  const page = new PreparedHost(devices, boot, async () => {
    if (++attempts === 1) throw new Error('offline');
    return () => Promise.resolve(render);
  });
  context.gesture(() => platform.input.gesture('touchend'));
  await assert.rejects(page.activate(), /offline/);
  assert.equal(page.current.get(), null);
  assert.equal(platform.disposals, 0);
  const host = await page.activate();
  assert.equal(host, page.current.get());
  assert.equal(context.resumeCalls, 1);
  assert.equal(attempts, 2);
  page.dispose();
});

void test('an unsupported GPU closes the title devices once and publishes the fallback', async () => {
  const t = setup();
  t.arrive();
  t.renderer.finish('unsupported');
  assert.equal(await t.page.activate(), 'unsupported');
  assert.equal(t.page.current.get(), 'unsupported');
  t.page.dispose();
  assert.equal(t.platform.disposals, 1);
  t.render.dispose();
});

void test('a renderer setup failure is terminal and a second holder cannot duplicate the device', async () => {
  const { devices, render, platform } = rigDevices();
  const problem = new Error('graphics init');
  const page = new PreparedHost(
    devices,
    openBoot(platform.kv, devices.wallMs()),
    async () => () => Promise.reject(problem),
  );
  await assert.rejects(page.activate(), problem);
  assert.equal(page.current.get(), problem);
  await assert.rejects(page.activate(), /disposed/);
  assert.equal(platform.disposals, 1);
  render.dispose();
});
