import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CanvasTextSystem,
  Container,
  extensions,
  Sprite,
  TexturePool,
} from 'pixi.js';
import type { GpuOwner } from '../src/index.ts';
import {
  advance,
  filePicture,
  mockTimers,
  openHost,
  openPhoneHost,
  outage,
} from './support/host.ts';

/** An owner that counts its restores and disposals. */
function counted(label: string, bytes = 0) {
  const counts = { restores: 0, disposals: 0 };
  const owner: GpuOwner = {
    label,
    bytes: () => bytes,
    restore: () => {
      counts.restores += 1;
    },
    dispose: () => {
      counts.disposals += 1;
    },
  };
  return { owner, counts };
}

void test('a text-free host meters draws before and after context loss without a canvas text extension', async (t) => {
  extensions.remove(CanvasTextSystem);
  t.after(() => extensions.add(CanvasTextSystem));
  const rig = await openPhoneHost(t);
  const { host, budget } = rig;
  assert.equal(host.renderer.canvasText, undefined);
  host.scope('level').own(counted('scene', 5412).owner);
  host.render();
  assert.equal(budget.used('gpu'), 5412);
  mockTimers(t);
  await outage(t, rig);
  assert.deepEqual(rig.events, ['lost', 'restored']);
  assert.equal(budget.used('gpu'), 5412);
});

void test('a tablet crossing reserves one scene for the next volley before sending either a loose page or an idle prop', async (t) => {
  const rig = await openPhoneHost(t);
  const { host, budget } = rig;
  const mb = 1024 * 1024;
  host.resize({ width: 1366, height: 1024, dpr: 2 });
  const upload: typeof host.trackPicture = (image, url, files) =>
    host.uploads.stageOpening(image, url, files, 'crossfade');
  budget.hold('current', 'gpu', 154 * mb);
  budget.hold('open', 'imageCopies', 25 * mb);
  const page = await filePicture(rig, '/arrival.webp', 512, 512, upload);
  assert.equal(page.bitmap.width, 512);
  // An arriving cast can borrow the next prop slot before the first
  // kick. A speculative picture cannot spend that same slot twice.
  budget.hold('current', 'gpu', 152 * mb);
  const extra = await filePicture(rig, '/extra.webp', 512, 512, upload);
  assert.equal(extra.bitmap.width, 512);
  extra.release();
  // A decode can be in flight as the device goes away. Resuming the
  // same handoff must respect the same space as an uninterrupted trip.
  mockTimers(t);
  const gl = rig.gl();
  gl.lose();
  const late = await filePicture(rig, '/late.webp', 512, 512, upload);
  gl.restore();
  await advance(t);
  assert.deepEqual([host.state, late.bitmap.width], ['ready', 512]);
  const first = host.stage.addChild(new Sprite(late.texture));
  host.invalidate();
  host.render();
  assert.deepEqual(
    [late.bitmap.width, late.media.bitmaps.length, budget.used('gpu')],
    [0, 1, 153 * mb],
  );
  first.destroy();
  late.release();
  host.uploads.stageBackdrop(page.texture, 'prop');
  host.render();
  assert.equal(page.bitmap.width, 512);
  budget.release('current');
  host.uploads.stageBackdrop(page.texture, 'prop');
  host.render();
  assert.equal(page.bitmap.width, 0);
  page.release();
  budget.release('open');
});

void test('a redraw publishes scope and idle target bytes without calling fit or forcing a tier', async (t) => {
  const { host, budget } = await openPhoneHost(t);
  let now = 1050;
  host.scope('level').own({
    label: 'live surface',
    bytes: () => now,
    restore() {},
    dispose() {},
  });
  host.render();
  assert.equal(budget.used('gpu'), now);
  const idle = TexturePool.getOptimalTexture({ width: 175, height: 240 });
  TexturePool.returnTexture(idle);
  now = budget.caps.gpu;
  host.invalidate();
  host.render();
  assert.equal(budget.used('gpu'), now + 256 * 256 * 4);
  assert.equal(host.quality.get(), 0);
  host.scope('level').dispose();
  host.invalidate();
  host.render();
  assert.equal(budget.used('gpu'), 0);
});

void test('scopes nest page, game, run and level; disposing the run (Again) ends its level, and the next ask starts fresh ones under the same game', async () => {
  const { host } = await openHost();
  const game = host.scope('game');
  const run = host.scope('run');
  const level = host.scope('level');
  assert.deepEqual(
    [host.scope('page').name, game.name, run.name, level.name],
    ['page', 'page/game', 'page/game/run', 'page/game/run/level'],
  );
  run.dispose();
  assert.deepEqual(
    [run.disposed, level.disposed, game.disposed],
    [true, true, false],
  );
  assert.deepEqual(host.live('run'), []);
  const again = host.scope('level');
  assert.notEqual(again, level);
  assert.equal(again.name, 'page/game/run/level');
  assert.equal(host.scope('game'), game);
  host.dispose();
});

void test('twenty runs, each with a level of owners, targets, pools and sprites, leave live() and the GPU texture count where they started', async () => {
  const { host, gl } = await openHost();
  const stage = new Container();
  host.stage.addChild(stage);
  host.render();
  const textures = gl().textures;
  const baseline = host.live();
  for (let cycle = 0; cycle < 20; cycle += 1) {
    const run = host.scope('run');
    const level = host.scope('level');
    run.own(counted('score').owner);
    level.own(counted('glow', 1024).owner);
    level.target({
      w: 64,
      h: 32,
      label: 'trail',
      redraw: (rt) => host.renderer.render({ container: stage, target: rt }),
    });
    run.target({
      w: 16,
      h: 16,
      label: 'badge',
      redraw: (rt) => host.renderer.render({ container: stage, target: rt }),
    });
    const sprites = level.pool(() => new Sprite(), 4);
    const shown = Array.from({ length: 6 }, () =>
      stage.addChild(sprites.get()),
    );
    stage.removeChildren();
    for (const sprite of shown) sprites.put(sprite);
    assert.equal(host.live('level').length, 3);
    assert.equal(gl().textures, textures + 2);
    run.dispose();
    assert.deepEqual([host.live('run'), host.live('level')], [[], []]);
  }
  assert.deepEqual(host.live(), baseline);
  assert.equal(gl().textures, textures);
  host.dispose();
});

void test('a target draws at once and again after every restore, and a scope counts its owners and targets at w*h*4 bytes, children included', async (t) => {
  const rig = await openHost();
  const { host } = rig;
  let redraws = 0;
  const run = host.scope('run');
  run.own(counted('glow', 1000).owner);
  host
    .scope('level')
    .target({ w: 10, h: 20, label: 'trail', redraw: () => (redraws += 1) });
  assert.equal(redraws, 1);
  assert.deepEqual([host.scope('level').bytes(), run.bytes()], [800, 1800]);
  mockTimers(t);
  await outage(t, rig);
  assert.equal(redraws, 2);
  host.dispose();
});

void test('a target made while the context is lost first draws when the restore opens the gate', async (t) => {
  const { host, gl } = await openHost();
  mockTimers(t);
  gl().lose();
  let redraws = 0;
  host
    .scope('level')
    .target({ w: 4, h: 4, label: 'late', redraw: () => (redraws += 1) });
  assert.equal(redraws, 0);
  gl().restore();
  await advance(t);
  assert.deepEqual([redraws, host.state], [1, 'ready']);
  host.dispose();
});

void test('a pool keeps at most cap idle objects, frees the ones over it, and frees its idle ones with its scope', async () => {
  const { host } = await openHost();
  const freed: number[] = [];
  let made = 0;
  const pool = host.scope('level').pool(() => {
    const id = (made += 1);
    return { destroy: () => freed.push(id) };
  }, 2);
  const held = [pool.get(), pool.get(), pool.get()];
  for (const item of held) pool.put(item);
  assert.deepEqual([pool.idle, pool.cap, freed], [2, 2, [3]]);
  assert.equal(pool.get(), held[1]);
  host.scope('run').dispose();
  assert.deepEqual(freed, [3, 1]);
  assert.throws(
    () => host.scope('level').pool(() => ({ destroy: () => undefined }), 1.5),
    /\[AGENT FIX\]: a pool cap is a whole number/,
  );
  host.dispose();
});

void test('an owner handed to a disposed scope is freed at once and never restored after a loss', async (t) => {
  const rig = await openHost();
  const { host } = rig;
  const level = host.scope('level');
  level.dispose();
  const late = counted('late');
  level.own(late.owner);
  assert.deepEqual(late.counts, { restores: 0, disposals: 1 });
  mockTimers(t);
  await outage(t, rig);
  assert.deepEqual([late.counts.restores, host.state], [0, 'ready']);
  host.dispose();
});

void test('a scaled stain strip allocates whole texels and fit counts the actual backing store', async () => {
  const { host, budget } = await openHost();
  const scope = host.scope('level');
  const strip = scope.target({
    w: 1800 * 1.1,
    h: 150 * 1.1,
    label: 'blood',
    redraw: () => undefined,
  });
  host.fit();
  assert.deepEqual(
    [strip.source.pixelWidth, strip.source.pixelHeight],
    [1980, 165],
  );
  assert.equal(budget.used('gpu'), 1980 * 165 * 4);
  strip.resize(123, 99, 2);
  host.fit();
  assert.equal(budget.used('gpu'), 246 * 198 * 4);
  scope.dispose();
  assert.equal(budget.used('gpu'), 0);
  host.dispose();
});
