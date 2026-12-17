import assert from 'node:assert/strict';
import test from 'node:test';
import { Ticker } from 'pixi.js';
import { createBudget, DEVICE_BUDGETS } from '../../core/src/index.ts';
import { createRenderHost } from '../src/index.ts';
import {
  catalog,
  type FakeCanvas,
  FakePictures,
  fakePage,
  glOf,
  type TestGroup,
  type TestId,
} from './support/gl.ts';
import { countDraws, openHost } from './support/host.ts';

/** Options for a host on the test catalog. */
function options() {
  return {
    maxDpr: 2,
    budget: createBudget(DEVICE_BUDGETS.mobile),
    tier: 0 as const,
    now: () => 0,
    cpuCopy: 'encoded' as const,
    catalog,
    pictures: new FakePictures(),
  };
}

void test('createRenderHost on a WebGL2 page releases its scratch probe and draws on a fresh canvas in the container at min(dpr, maxDpr)', async () => {
  const { host, page } = await openHost();
  const [probe, drawn] = page.doc.canvases;
  assert.equal(page.doc.canvases.length, 2);
  assert.equal(host.canvas, drawn);
  assert.equal(glOf(probe).losses, 1);
  assert.equal(glOf(drawn).lost, false);
  assert.deepEqual(page.container.children, [drawn]);
  assert.equal(host.renderer.context.webGLVersion, 2);
  assert.equal(host.renderer.resolution, 2);
  assert.deepEqual([host.canvas.width, host.canvas.height], [1600, 900]);
  assert.equal(host.state, 'ready');
  host.dispose();
});

void test('createRenderHost without WebGL2 resolves unsupported after the probe alone, leaving the container empty and the ticker as it was', async () => {
  const page = fakePage();
  page.driver.webgl2 = false;
  const { autoStart, started } = Ticker.system;
  const host = await createRenderHost<TestId, TestGroup>(
    page.element,
    options(),
  );
  assert.equal(host, 'unsupported');
  assert.equal(page.doc.canvases.length, 1);
  assert.deepEqual(page.container.children, []);
  assert.deepEqual(
    [Ticker.system.autoStart, Ticker.system.started],
    [autoStart, started],
  );
});

void test('a canvas that refuses webgl2 after the probe passed resolves unsupported, and Pixi never asks it for a WebGL1 context', async () => {
  const page = fakePage();
  const make = page.doc.createElement.bind(page.doc);
  page.doc.createElement = (tag: string) => {
    if (page.doc.canvases.length === 1) page.driver.webgl2 = false;
    return make(tag);
  };
  const host = await createRenderHost<TestId, TestGroup>(
    page.element,
    options(),
  );
  assert.equal(host, 'unsupported');
  const refused: FakeCanvas | undefined = page.doc.canvases[1];
  assert.equal(page.doc.canvases.length, 2);
  assert.equal(refused?.context, null);
  assert.deepEqual(page.container.children, []);
});

void test("Pixi's system ticker stays stopped while a host lives, pumped by render() at the host's clock in ms, and is put back by dispose()", async () => {
  const { autoStart } = Ticker.system;
  const { host, at } = await openHost();
  assert.deepEqual(
    [Ticker.system.autoStart, Ticker.system.started],
    [false, false],
  );
  at(12.5);
  host.render();
  assert.equal(Ticker.system.lastTime, 12_500);
  host.dispose();
  assert.equal(Ticker.system.autoStart, autoStart);
});

void test("a host stops Pixi's system ticker even when something already started it, and dispose() starts it again", async () => {
  Ticker.system.start();
  assert.equal(Ticker.system.started, true);
  const { host } = await openHost();
  assert.equal(Ticker.system.started, false);
  host.dispose();
  assert.equal(Ticker.system.started, true);
  Ticker.system.stop();
});

void test('render() draws the stage once per invalidate, and not at all while nothing changed', async () => {
  const rig = await openHost();
  const { host } = rig;
  const draws = countDraws(rig);
  host.render();
  host.render();
  host.invalidate();
  host.render();
  host.render();
  assert.equal(draws(), 2);
  host.dispose();
});

void test('dispose() destroys the renderer, loses its context once, removes the canvas and frees every scope', async () => {
  const { host, page, gl } = await openHost();
  const context = gl();
  host.scope('level').own({ label: 'probe', dispose: () => undefined });
  assert.deepEqual(host.live(), ['page/game/run/level:probe']);
  host.dispose();
  assert.deepEqual(page.container.children, []);
  assert.deepEqual([context.lost, context.losses], [true, 1]);
  assert.deepEqual(host.live(), []);
  assert.equal(host.state, 'disposed');
  host.dispose();
  assert.equal(context.losses, 1);
});

void test('capture() draws the stage and resolves the canvas as PNG bytes', async () => {
  const { host } = await openHost();
  const png = await host.capture();
  assert.deepEqual(
    Array.from(png.subarray(0, 8)),
    [137, 80, 78, 71, 13, 10, 26, 10],
  );
  host.dispose();
});
