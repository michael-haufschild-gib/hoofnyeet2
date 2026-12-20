import assert from 'node:assert/strict';
import test from 'node:test';
import { createScope, type ViewportInfo } from '@kiln/core';
import { webFrames } from '../src/frames.ts';
import { webLifecycle } from '../src/lifecycle.ts';
import {
  insetsInside,
  sameViewport,
  ViewportWatch,
  webViewport,
} from '../src/viewport.ts';
import { asHtml, FakeElement } from './support/element.ts';
import { FakePage } from './support/page.ts';

const NONE = { top: 0, right: 0, bottom: 0, left: 0 };

/** A ViewportWatch on a fake page whose container the test resizes. */
function watched() {
  const page = new FakePage();
  const scope = createScope('test');
  const frames = webFrames(page, webLifecycle(page, scope), scope);
  let info: ViewportInfo = { width: 390, height: 844, dpr: 3, safe: NONE };
  let measured = 0;
  const watch = new ViewportWatch(frames, () => {
    measured += 1;
    return info;
  });
  const seen: ViewportInfo[] = [];
  watch.subscribe((viewport) => seen.push(viewport));
  return {
    page,
    watch,
    seen,
    set: (next: Partial<ViewportInfo>) => {
      info = { ...info, ...next };
    },
    measured: () => measured,
  };
}

/** webViewport on a fake page whose container fills its 390 × 844 window at DPR 3, and every viewport it published. */
function viewed() {
  const page = new FakePage();
  page.devicePixelRatio = 3;
  page.innerWidth = 390;
  page.innerHeight = 844;
  const container = new FakeElement();
  container.box = { left: 0, top: 0, width: 390, height: 844 };
  const scope = createScope('test');
  const frames = webFrames(page, webLifecycle(page, scope), scope);
  const viewport = webViewport(asHtml(container), page, frames, scope);
  const seen: ViewportInfo[] = [];
  viewport.subscribe((info) => seen.push(info));
  /** The window and the container turn landscape, as a rotation leaves them. */
  const rotate = () => {
    page.innerWidth = 844;
    page.innerHeight = 390;
    container.box = { left: 0, top: 0, width: 844, height: 390 };
  };
  /** The visual viewport says it resized. */
  const visualResize = () =>
    page.visualViewport?.dispatchEvent(new Event('resize'));
  return {
    page,
    container,
    scope,
    viewport,
    frames,
    seen,
    rotate,
    visualResize,
  };
}

void test('a rotation heard through window resize, the container ResizeObserver and visualViewport resize reaches subscribers once, at the next frame', () => {
  const view = viewed();
  view.rotate();
  view.page.fire('resize');
  view.page.resized();
  view.visualResize();
  assert.equal(view.page.requested, 1);
  assert.deepEqual(view.seen, []);
  view.page.frame(16);
  assert.deepEqual(view.seen, [
    { width: 844, height: 390, dpr: 3, safe: NONE },
  ]);
});

void test('window resize, the ResizeObserver on the container and visualViewport resize each publish a rotation on their own', () => {
  const sources: Record<string, (view: ReturnType<typeof viewed>) => void> = {
    window: ({ page }) => page.fire('resize'),
    observer: ({ page }) => page.resized(),
    visual: ({ visualResize }) => visualResize(),
  };
  const widths = Object.entries(sources).map(([name, fire]) => {
    const view = viewed();
    view.rotate();
    fire(view);
    view.page.frame(16);
    assert.equal(view.page.observers[0]?.targets[0], view.container);
    return [name, view.seen.map((viewport) => viewport.width)];
  });
  assert.deepEqual(Object.fromEntries(widths), {
    window: [844],
    observer: [844],
    visual: [844],
  });
});

void test('a pixel ratio change heard by the resolution media query is published, and the query is re-armed at the new ratio only', () => {
  const view = viewed();
  const first = view.page.query('(resolution: 3dppx)');
  view.page.devicePixelRatio = 2;
  first.change();
  view.page.frame(16);
  first.change();
  assert.equal(view.page.requested, 0);
  view.page.devicePixelRatio = 1;
  view.page.query('(resolution: 2dppx)').change();
  view.page.frame(32);
  assert.deepEqual(
    view.seen.map((viewport) => viewport.dpr),
    [2, 1],
  );
});

void test('the safe-area insets env() reports are published, and dispose removes the probe and every listener', () => {
  const view = viewed();
  assert.equal(view.container.children.length, 1);
  view.page.safeArea = { top: 47, right: 0, bottom: 34, left: 0 };
  view.page.fire('resize');
  view.page.frame(16);
  assert.deepEqual(
    view.seen.map((viewport) => viewport.safe),
    [{ top: 47, right: 0, bottom: 34, left: 0 }],
  );
  view.scope.dispose();
  assert.equal(view.container.children.length, 0);
  assert.equal(view.page.observers[0]?.connected, false);
  view.rotate();
  view.page.fire('resize');
  view.visualResize();
  view.page.query('(resolution: 3dppx)').change();
  assert.equal(view.viewport.get().width, 390);
});

void test('a poke that changes nothing tells no subscriber, and a later change at another frame tells them again', () => {
  const view = watched();
  view.watch.poke();
  view.page.frame(16);
  assert.equal(view.seen.length, 0);
  view.set({ dpr: 2 });
  view.watch.poke();
  view.page.frame(32);
  assert.deepEqual(
    view.seen.map((viewport) => viewport.dpr),
    [2],
  );
});

void test('get() reads the stored viewport between changes and measures afresh while a change waits for its frame', () => {
  const view = watched();
  assert.equal(view.measured(), 1);
  assert.equal(view.watch.get().width, 390);
  assert.equal(view.measured(), 1);
  view.set({ width: 500 });
  view.watch.poke();
  assert.equal(view.watch.get().width, 500);
  assert.equal(view.measured(), 2);
});

void test('close() drops a measurement waiting for its frame so subscribers hear nothing more', () => {
  const view = watched();
  view.set({ width: 1 });
  view.watch.poke();
  view.watch.close();
  assert.equal(view.page.requested, 0);
  view.page.frame(16);
  assert.deepEqual(view.seen, []);
});

void test('insetsInside keeps the part of a notch and home indicator that falls inside the container', () => {
  const safe = { top: 47, right: 0, bottom: 34, left: 0 };
  const full = {
    left: 0,
    top: 0,
    right: 390,
    bottom: 844,
    width: 390,
    height: 844,
  };
  assert.deepEqual(insetsInside(safe, full, 390, 844), safe);
  const below = {
    left: 0,
    top: 60,
    right: 390,
    bottom: 800,
    width: 390,
    height: 740,
  };
  assert.deepEqual(insetsInside(safe, below, 390, 844), NONE);
  const landscape = {
    left: 40,
    top: 0,
    right: 844,
    bottom: 390,
    width: 804,
    height: 390,
  };
  const side = { top: 0, right: 47, bottom: 21, left: 47 };
  assert.deepEqual(insetsInside(side, landscape, 844, 390), {
    top: 0,
    right: 47,
    bottom: 21,
    left: 7,
  });
});

void test('sameViewport compares size, ratio and each inset, and nothing else', () => {
  const base: ViewportInfo = { width: 1, height: 2, dpr: 3, safe: NONE };
  assert.equal(sameViewport(base, { ...base, safe: { ...NONE } }), true);
  assert.equal(
    sameViewport(base, { ...base, safe: { ...NONE, left: 1 } }),
    false,
  );
  assert.equal(sameViewport(base, { ...base, dpr: 2 }), false);
  assert.equal(sameViewport(base, { ...base, height: 3 }), false);
});

void test('a late rotation reaches a running draw listener before it paints the next frame, preserving listener order', () => {
  const view = viewed();
  const drawn: number[] = [];
  const width = () => view.seen.at(-1)?.width ?? 390;
  view.frames.onFrame(() => drawn.push(width()));
  view.frames.onFrame(() => drawn.push(-width()));
  view.page.frame(16);
  view.rotate();
  view.page.fire('resize');
  view.visualResize();
  view.page.frame(32);
  view.page.frame(48);
  assert.deepEqual(drawn, [390, -390, 844, -844, 844, -844]);
  assert.equal(view.seen.length, 1);
  view.scope.dispose();
  assert.equal(view.page.requested, 0);
});
