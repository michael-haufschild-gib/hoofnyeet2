import assert from 'node:assert/strict';
import test from 'node:test';
import { createScope, type LifecycleEvent } from '@kiln/core';
import { webLifecycle } from '../src/lifecycle.ts';
import { FakePage } from './support/page.ts';

/** A lifecycle on a fresh page, and every event it reports. */
function watched() {
  const page = new FakePage();
  const scope = createScope('test');
  const life = webLifecycle(page, scope);
  const seen: LifecycleEvent[] = [];
  life.on((event) => seen.push(event));
  return { page, scope, life, seen };
}

void test('the lifecycle reports hidden and visible once each when visibilitychange fires twice for each state', () => {
  const { page, life, seen } = watched();
  assert.equal(life.visibility, 'visible');
  page.setVisibility('hidden');
  page.setVisibility('hidden');
  assert.equal(life.visibility, 'hidden');
  page.setVisibility('visible');
  page.setVisibility('visible');
  assert.deepEqual(seen, ['hidden', 'visible']);
  assert.equal(life.visibility, 'visible');
});

void test('entering the back-forward cache (visibilitychange hidden, then pagehide) and leaving it reports each change once, in page order', () => {
  const { page, life, seen } = watched();
  page.setVisibility('hidden');
  page.fire('pagehide', { persisted: true });
  assert.equal(life.visibility, 'hidden');
  page.fire('pageshow', { persisted: true });
  assert.equal(life.visibility, 'visible');
  page.setVisibility('visible');
  page.setVisibility('hidden');
  page.fire('pagehide', { persisted: true });
  page.setVisibility('visible');
  page.fire('pageshow', { persisted: true });
  assert.deepEqual(seen, [
    'hidden',
    'pagehide',
    'restored',
    'hidden',
    'pagehide',
    'visible',
    'restored',
  ]);
});

void test('Safari firing pagehide before visibilitychange hides the page at pagehide and reports no second hidden', () => {
  const { page, life, seen } = watched();
  page.fire('pagehide', { persisted: false });
  assert.equal(life.visibility, 'hidden');
  page.setVisibility('hidden');
  page.fire('pageshow', { persisted: true });
  page.setVisibility('visible');
  assert.deepEqual(seen, ['pagehide', 'restored']);
});

void test('a pageshow of a fresh load is not reported, and blur and focus are reported without changing visibility', () => {
  const { page, life, seen } = watched();
  page.fire('pageshow', { persisted: false });
  page.fire('blur');
  assert.equal(life.visibility, 'visible');
  page.fire('focus');
  assert.deepEqual(seen, ['blur', 'focus']);
});

void test('a page that loads hidden starts with visibility hidden and reports its first showing as visible', () => {
  const page = new FakePage();
  page.document.visibilityState = 'hidden';
  const life = webLifecycle(page, createScope('test'));
  const seen: LifecycleEvent[] = [];
  life.on((event) => seen.push(event));
  assert.equal(life.visibility, 'hidden');
  page.setVisibility('visible');
  assert.deepEqual(seen, ['visible']);
});

void test('after its scope is disposed the lifecycle hears none of the page events it listened to', () => {
  const { page, scope, seen } = watched();
  scope.dispose();
  page.setVisibility('hidden');
  page.fire('pagehide', { persisted: true });
  page.fire('pageshow', { persisted: true });
  page.fire('blur');
  page.fire('focus');
  assert.deepEqual(seen, []);
});
