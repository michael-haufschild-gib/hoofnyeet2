import assert from 'node:assert/strict';
import test from 'node:test';
import { createScope, type Json } from '@kiln/core';
import { webFrames } from '../src/frames.ts';
import { webLifecycle } from '../src/lifecycle.ts';
import { webInput } from '../src/wire.ts';
import { FakeElement } from './support/element.ts';
import { BOX, LEGS, VIEWPORT } from './support/input.ts';
import { FakePage, withFields } from './support/page.ts';

/** A client x on the left zone and one on the right zone. */
const LEFT = BOX.left + 50;
const RIGHT = BOX.left + 350;

/** webInput on a fake page, its container where BOX and VIEWPORT put it, bound to LEGS, and the actions it pressed. */
function wired() {
  const page = new FakePage();
  const container = new FakeElement();
  container.box = { ...BOX, width: VIEWPORT.width, height: VIEWPORT.height };
  const scope = createScope('test');
  const lifecycle = webLifecycle(page, scope);
  const frames = webFrames(page, lifecycle, scope);
  const viewport = { get: () => VIEWPORT, subscribe: () => () => undefined };
  const input = webInput(
    container,
    page,
    { lifecycle, viewport, frames },
    scope,
  );
  input.bind(LEGS);
  const seen: string[] = [];
  input.onAction((action: Json, ms: number) =>
    seen.push(`${JSON.stringify(action)} at ${ms}`),
  );
  /** A plain keydown or keyup of `code` on the window, stamped `timeStamp`. */
  const key = (type: 'keydown' | 'keyup', code: string, timeStamp = 0) =>
    page.dispatchEvent(
      withFields(new Event(type, { cancelable: true }), {
        code,
        repeat: false,
        ctrlKey: false,
        metaKey: false,
        altKey: false,
        isComposing: false,
        timeStamp,
      }),
    );
  /** Finger `pointerId` goes down at client `x` on the container; a `lost` one the browser has already ended. */
  const down = (pointerId: number, x: number, timeStamp = 0, lost = false) => {
    if (!lost) container.down.add(pointerId);
    container.dispatchEvent(
      withFields(new Event('pointerdown', { cancelable: true }), {
        pointerId,
        pointerType: 'touch',
        button: 0,
        buttons: 1,
        clientX: x,
        clientY: BOX.top + 10,
        timeStamp,
      }),
    );
  };
  /** A pointerup, pointercancel or lostpointercapture of `pointerId` on the container. */
  const end = (type: string, pointerId: number) => {
    container.down.delete(pointerId);
    container.dispatchEvent(withFields(new Event(type), { pointerId }));
  };
  return { page, container, scope, input, seen, key, down, end };
}

void test('only mapped mouse defaults on the game surface are prevented, until rebind or disposal', () => {
  const { container, input, scope, seen } = wired();
  const prevented = (
    type: string,
    button: number,
    pointerType = 'mouse',
    clientX = LEFT,
  ) => {
    const event = withFields(new Event(type, { cancelable: true }), {
      button,
      pointerType,
      clientX,
      clientY: BOX.top + 10,
    });
    container.dispatchEvent(event);
    return event.defaultPrevented;
  };
  const defaults = () => [
    prevented('contextmenu', 2),
    prevented('mousedown', 1),
    prevented('auxclick', 1),
  ];
  assert.deepEqual(defaults(), [false, false, false]);
  input.bind({ mouse: { 1: 'S' } });
  assert.deepEqual(defaults(), [false, true, true]);
  input.bind({ mouse: { 2: 'R' } });
  assert.deepEqual(defaults(), [true, false, false]);
  input.bind({ mouse: { 0: 'L', 1: 'S', 2: 'R' } });
  assert.deepEqual(defaults(), [true, true, true]);
  assert.deepEqual(
    [
      prevented('mousedown', 0),
      prevented('contextmenu', 0),
      prevented('contextmenu', 2, 'pen'),
      prevented('contextmenu', 2, 'touch'),
      prevented('contextmenu', 2, 'mouse', BOX.left - 1),
    ],
    [false, false, false, false, false],
  );
  input.bind({});
  assert.deepEqual(defaults(), [false, false, false]);
  input.bind({ mouse: { 1: 'S', 2: 'R' } });
  scope.dispose();
  assert.deepEqual(defaults(), [false, false, false]);
  assert.deepEqual(seen, []);
});

void test('blur, hidden, pagehide and a keyup each end the hold on a key, so its next keydown presses, while focus ends none', () => {
  const ends: Record<string, (view: ReturnType<typeof wired>) => void> = {
    blur: ({ page }) => page.fire('blur'),
    hidden: ({ page }) => {
      page.setVisibility('hidden');
      page.setVisibility('visible');
    },
    pagehide: ({ page }) => {
      page.fire('pagehide', { persisted: true });
      page.fire('pageshow', { persisted: true });
    },
    keyup: ({ key }) => key('keyup', 'KeyF'),
    focus: ({ page }) => page.fire('focus'),
  };
  const presses = Object.entries(ends).map(([name, endHold]) => {
    const view = wired();
    view.key('keydown', 'KeyF', 1);
    endHold(view);
    view.key('keydown', 'KeyF', 2);
    return [name, view.seen];
  });
  const twice = ['"L" at 1', '"L" at 2'];
  assert.deepEqual(Object.fromEntries(presses), {
    blur: twice,
    hidden: twice,
    pagehide: twice,
    keyup: twice,
    focus: ['"L" at 1'],
  });
});

void test('fingers on the container press their zones with their event stamps and are captured, and one the browser already ended still presses', () => {
  const { container, seen, down } = wired();
  down(1, LEFT, 10);
  down(2, RIGHT, 11);
  down(3, RIGHT, 12, true);
  assert.deepEqual(seen, ['"L" at 10', '"R" at 11', '"R" at 12']);
  assert.deepEqual([...container.captured], [1, 2]);
});

void test('pointerup, pointercancel and lostpointercapture each end the hold on their pointer, so blur releases only the capture still held', () => {
  const { page, container, down, end } = wired();
  for (const pointerId of [1, 2, 3, 4]) down(pointerId, LEFT);
  end('pointerup', 1);
  end('pointercancel', 2);
  end('lostpointercapture', 3);
  page.fire('blur');
  assert.deepEqual(container.released, [4]);
});

void test('dispose releases every pointer still captured, takes its style off the container and stops every listener', () => {
  const { container, scope, seen, key, down } = wired();
  assert.equal(container.style.getPropertyValue('touch-action'), 'none');
  down(1, LEFT, 1);
  down(2, RIGHT, 2);
  scope.dispose();
  assert.deepEqual([...container.captured], []);
  assert.deepEqual([...container.style.properties], []);
  key('keydown', 'KeyJ', 3);
  down(3, LEFT, 4);
  assert.deepEqual(seen, ['"L" at 1', '"R" at 2']);
});

void test('a touch starting within 20 px of either side edge of the window has its default prevented, and one inside does not', () => {
  const { container } = wired();
  const prevented = [5, 1275, 640].map((clientX) => {
    const event = withFields(new Event('touchstart', { cancelable: true }), {
      changedTouches: [{ clientX }],
    });
    container.dispatchEvent(event);
    return event.defaultPrevented;
  });
  assert.deepEqual(prevented, [true, true, false]);
});

void test('the two wheel directions tap once at the event stamp, ignore momentum and relinquish the page on unbind', () => {
  const { input, page, seen, container, scope } = wired();
  const wheel = (deltaY: number, timeStamp: number, extra = {}) => {
    const event = withFields(new Event('wheel', { cancelable: true }), {
      clientX: LEFT,
      clientY: BOX.top + 10,
      timeStamp,
      deltaY,
      deltaX: 0,
      deltaMode: 0,
      ...extra,
    });
    container.dispatchEvent(event);
    return event.defaultPrevented;
  };
  assert.equal(wheel(60, 2), false);
  input.bind({ mouse: { wheel: 'power' } });
  assert.equal(wheel(-6, 100), true);
  assert.equal(wheel(-3, 116), true);
  assert.equal(wheel(-1, 133), true);
  assert.equal(wheel(8, 150), true);
  assert.equal(wheel(1, 170, { deltaMode: 1 }), true);
  assert.equal(wheel(5, 200, { deltaX: 15 }), false);
  assert.equal(wheel(5, 201, { ctrlKey: true }), false);
  assert.equal(wheel(5, 202, { metaKey: true }), false);
  assert.equal(wheel(5, 203, { clientX: BOX.left - 1 }), false);
  page.fire('blur');
  assert.equal(wheel(20, 205), true);
  assert.equal(wheel(20, 330), true);
  assert.equal(wheel(0, 350), false);
  input.bind({ mouse: { wheel: 'power' }, enabled: () => false });
  assert.equal(wheel(100, 400), false);
  input.bind({});
  assert.equal(wheel(90, 420), false);
  input.bind({ mouse: { wheel: 'power' } });
  scope.dispose();
  assert.equal(wheel(90, 500), false);
  assert.deepEqual(
    seen,
    [100, 150, 170, 205, 330].map((at) => '"power" at ' + at),
  );
});

void test('mapped side buttons keep the back and forward clicks in the arena until the menu opens', () => {
  const { container, input, scope } = wired();
  input.bind({ mouse: { 3: 'left', 4: 'right' } });
  for (const button of [3, 4]) {
    for (const type of ['mousedown', 'mouseup', 'auxclick']) {
      const event = withFields(new Event(type, { cancelable: true }), {
        button,
        clientX: LEFT,
        clientY: BOX.top + 10,
      });
      container.dispatchEvent(event);
      assert.equal(event.defaultPrevented, true);
    }
  }
  input.bind({});
  const page = withFields(new Event('auxclick', { cancelable: true }), {
    button: 3,
    clientX: LEFT,
    clientY: BOX.top + 10,
  });
  container.dispatchEvent(page);
  assert.equal(page.defaultPrevented, false);
  scope.dispose();
});
