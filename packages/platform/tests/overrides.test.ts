import assert from 'node:assert/strict';
import { getEventListeners } from 'node:events';
import test, { type TestContext } from 'node:test';
import type { Json, LifecycleEvent } from '@kiln/core';
import { FakePlatform } from '../../testkit/src/index.ts';
import { webPlatform } from '../src/index.ts';
import { asHtml, FakeElement } from './support/element.ts';
import { FakePage } from './support/page.ts';

/** Run the public web factory against the same event targets as the port tests. */
function fixture(t: TestContext) {
  const page = new FakePage();
  page.matching.add('(pointer: fine)');
  const old = Object.getOwnPropertyDescriptor(globalThis, 'window');
  Object.defineProperty(globalThis, 'window', {
    value: page,
    configurable: true,
  });
  t.after(() => {
    if (old) Object.defineProperty(globalThis, 'window', old);
    else Reflect.deleteProperty(globalThis, 'window');
  });
  const box = new FakeElement();
  return { page, box, container: asHtml(box) };
}

void test('webPlatform without overrides keeps browser storage, device class and gesture-gated vibration', (t) => {
  const { page, container } = fixture(t);
  const pulses: number[] = [];
  page.navigator.vibrate = (ms: number) => pulses.push(ms);
  page.memory.setItem('slot', 'browser');
  const platform = webPlatform(container);
  assert.equal(platform.kv.get('slot'), 'browser');
  assert.equal(platform.kv.set('slot', 'changed'), 'ok');
  assert.equal(page.memory.getItem('slot'), 'changed');
  assert.equal(platform.deviceClass, 'desktop');
  platform.haptics.pulse(19);
  page.fire('click');
  platform.haptics.pulse(21);
  page.fire('pointerdown');
  platform.haptics.pulse(23);
  assert.deepEqual(pulses, [23]);
  assert.equal(getEventListeners(page, 'storage').length, 1);
  platform.dispose();
  assert.equal(getEventListeners(page, 'storage').length, 0);
});

void test('webPlatform uses supplied storage while one page owns input, viewport and frames', (t) => {
  const { page, box, container } = fixture(t);
  const shell = new FakePlatform({
    stored: { slot: 'shell' },
  });
  page.memory.setItem('slot', 'browser');
  const platform = webPlatform(container, {
    kv: shell.kv,
  });
  assert.equal(platform.kv.get('slot'), 'shell');
  assert.equal(platform.kv.set('slot', 'changed'), 'ok');
  assert.equal(shell.kv.get('slot'), 'changed');
  assert.equal(page.memory.getItem('slot'), 'browser');
  assert.equal(getEventListeners(page, 'storage').length, 0);
  assert.equal(platform.deviceClass, 'desktop');
  assert.equal(getEventListeners(page, 'blur').length, 1);
  assert.equal(getEventListeners(box, 'pointerdown').length, 1);
  assert.deepEqual(
    page.observers.map((o) => o.targets),
    [[box]],
  );
  const stamps: number[] = [];
  platform.frames.onFrame((ms) => stamps.push(ms));
  page.frame(77);
  assert.deepEqual(stamps, [77]);
  platform.dispose();
  platform.dispose();
  assert.equal(page.requested, 0);
  assert.equal(getEventListeners(page, 'blur').length, 0);
  assert.equal(getEventListeners(box, 'pointerdown').length, 0);
  assert.deepEqual(
    page.observers.map((o) => o.connected),
    [false],
  );
  assert.equal(box.children.length, 0);
  assert.equal(box.style.getPropertyValue('touch-action'), '');
});

function watchShell(t: TestContext, shell = new FakePlatform()) {
  const { page, container } = fixture(t);
  const platform = webPlatform(container, { lifecycle: shell.lifecycle });
  const seen: LifecycleEvent[] = [];
  platform.lifecycle.on((event) => seen.push(event));
  return { page, shell, platform, seen };
}

void test('webPlatform merges duplicate shell and page hides, clears held input and resumes frames only when both return', (t) => {
  const { page, shell, platform, seen } = watchShell(t);
  const presses: number[] = [];
  platform.input.bind({ keys: { KeyF: 'L' } });
  platform.input.onAction((_action, ms) => presses.push(ms));
  platform.frames.onFrame(() => undefined);
  const press = (timeStamp: number) =>
    page.fire('keydown', { code: 'KeyF', repeat: false, timeStamp });
  page.fire('blur');
  page.fire('focus');
  assert.equal(page.requested, 1);
  press(1);
  press(2);
  shell.emit('hidden');
  shell.emit('hidden');
  press(2.5);
  assert.equal(page.requested, 0);
  page.setVisibility('hidden');
  shell.emit('visible');
  assert.equal(page.requested, 0);
  page.setVisibility('visible');
  assert.equal(page.requested, 1);
  press(3);
  assert.deepEqual(presses, [1, 3]);
  page.setVisibility('hidden');
  shell.emit('hidden');
  page.setVisibility('visible');
  assert.equal(page.requested, 0);
  shell.emit('visible');
  shell.emit('visible');
  assert.equal(page.requested, 1);
  platform.dispose();
  shell.emit('hidden');
  page.setVisibility('hidden');
  assert.equal(page.requested, 0);
  assert.deepEqual(seen, [
    'blur',
    'focus',
    'hidden',
    'visible',
    'hidden',
    'visible',
  ]);
});

void test('webPlatform on a hidden shell defers a browser restore until the shell allows frames', (t) => {
  const shell = new FakePlatform();
  shell.emit('hidden');
  const { page, platform, seen } = watchShell(t, shell);
  platform.frames.onFrame(() => undefined);
  assert.equal(platform.lifecycle.visibility, 'hidden');
  page.fire('pagehide', { persisted: true });
  page.fire('pageshow', { persisted: true });
  assert.equal(page.requested, 0);
  shell.emit('visible');
  assert.equal(page.requested, 1);
  assert.deepEqual(seen, ['pagehide', 'restored']);
  platform.dispose();
});

void test('webPlatform releases page listeners and viewport probes if obtaining a shell port throws', (t) => {
  const { page, box, container } = fixture(t);
  const failure = new Error('shell closed');
  assert.throws(
    () =>
      webPlatform(container, {
        get kv(): never {
          throw failure;
        },
      }),
    failure,
  );
  assert.equal(getEventListeners(page, 'blur').length, 0);
  assert.equal(getEventListeners(box, 'pointerdown').length, 0);
  assert.equal(box.children.length, 0);
  assert.equal(page.requested, 0);
});

void test('native close marks an already hidden page clean before draining and disposal detaches it', (t) => {
  const { page, shell, platform, seen } = watchShell(t);
  page.setVisibility('hidden');
  shell.emit('pagehide');
  page.setVisibility('visible');
  assert.equal(platform.lifecycle.visibility, 'hidden');
  assert.deepEqual(seen, ['hidden', 'pagehide']);
  shell.emit('visible');
  platform.dispose();
  shell.emit('pagehide');
  assert.deepEqual(seen, ['hidden', 'pagehide', 'visible']);
});

void test('a shell exit and the final browser pagehide give the host one clean exit per attempt', (t) => {
  const { page, shell, platform, seen } = watchShell(t);
  shell.emit('pagehide');
  shell.emit('visible');
  shell.emit('hidden');
  shell.emit('pagehide');
  shell.emit('blur');
  page.setVisibility('hidden');
  page.fire('pagehide', { persisted: false });
  assert.deepEqual(seen, ['pagehide', 'visible', 'hidden', 'pagehide', 'blur']);
  assert.equal(platform.lifecycle.visibility, 'hidden');
  platform.dispose();
});

void test('an embedded shell alone owns visibility, storage and vibration while Escape keeps its native default', (t) => {
  const { page, container } = fixture(t);
  const shell = new FakePlatform({ stored: { slot: 'cloud' } });
  const pulses: number[] = [];
  page.navigator.vibrate = (ms: number) => pulses.push(ms);
  Object.defineProperty(page.document, 'visibilityState', {
    get() {
      throw new Error('The frame must never inspect page visibility');
    },
  });
  page.storageRefusal = new Error('no origin storage');
  const platform = webPlatform(container, {
    embedded: true,
    lifecycle: shell.lifecycle,
    kv: shell.kv,
  });
  t.after(() => platform.dispose());
  platform.frames.onFrame(() => undefined);
  const events: LifecycleEvent[] = [];
  platform.lifecycle.on((event) => events.push(event));
  assert.equal(getEventListeners(page.document, 'visibilitychange').length, 0);
  assert.equal(getEventListeners(page, 'pagehide').length, 0);
  assert.equal(getEventListeners(page, 'blur').length, 0);
  assert.equal(getEventListeners(page, 'storage').length, 0);
  assert.equal(platform.kv.get('slot'), 'cloud');
  assert.equal(platform.suspendMedia, platform.lifecycle);
  page.fire('pointerdown');
  platform.haptics.pulse(30);
  assert.equal(platform.caps.vibration, 'none');
  assert.deepEqual(pulses, []);
  const prevented: string[] = [];
  const actions: Json[] = [];
  const gestures: string[] = [];
  platform.input.bind({ keys: { KeyF: 'L' }, pause: ['Escape'] });
  platform.input.onAction((action) => actions.push(action));
  platform.input.onPause(() => actions.push('pause'));
  platform.input.onGesture((kind) => gestures.push(kind));
  const press = (code: string, repeat = false) =>
    page.fire('keydown', {
      code,
      repeat,
      preventDefault: () => prevented.push(code),
    });
  press('Escape');
  press('Escape', true);
  press('KeyF');
  shell.emit('hidden');
  page.fire('focus');
  press('Escape');
  page.fire('pointerdown');
  assert.equal(page.requested, 0);
  assert.deepEqual(gestures, ['keydown', 'keydown', 'keydown']);
  shell.emit('visible');
  assert.equal(page.requested, 1);
  press('KeyF');
  press('Escape');
  assert.deepEqual(actions, ['pause', 'L', 'L', 'pause']);
  assert.deepEqual(prevented, ['KeyF', 'KeyF']);
  platform.dispose();
  shell.emit('hidden');
  assert.deepEqual(events, ['hidden', 'visible']);
  assert.equal(getEventListeners(page, 'keydown').length, 0);
  assert.equal(page.requested, 0);
});
