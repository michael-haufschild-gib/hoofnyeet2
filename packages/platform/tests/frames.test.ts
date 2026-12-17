import assert from 'node:assert/strict';
import test from 'node:test';
import { createScope } from '@kiln/core';
import { webFrames } from '../src/frames.ts';
import { webLifecycle } from '../src/lifecycle.ts';
import { FakePage } from './support/page.ts';

/** Frames on a fresh page, with its lifecycle. */
function framed() {
  const page = new FakePage();
  const scope = createScope('test');
  const life = webLifecycle(page, scope);
  const frames = webFrames(page, life, scope);
  return { page, scope, frames };
}

void test('frames request nothing until a listener subscribes, then call it with each frame stamp from the next frame on', () => {
  const { page, frames } = framed();
  assert.equal(page.requested, 0);
  const stamps: number[] = [];
  frames.onFrame((ms) => stamps.push(ms));
  assert.equal(page.requested, 1);
  page.frame(16.5);
  page.frame(33.2);
  assert.deepEqual(stamps, [16.5, 33.2]);
  assert.equal(page.requested, 1);
});

void test('now() reads the page clock, the time line frame stamps and event stamps share', () => {
  const { page, frames } = framed();
  page.clockMs = 1234.5;
  assert.equal(frames.now(), 1234.5);
});

void test('two listeners share one animation frame request, and the request is cancelled once the last one leaves', () => {
  const { page, frames } = framed();
  const stopA = frames.onFrame(() => undefined);
  const stopB = frames.onFrame(() => undefined);
  assert.equal(page.requested, 1);
  stopA();
  assert.equal(page.requested, 1);
  stopB();
  assert.equal(page.requested, 0);
});

void test('a frame listener that throws stops no frames: the next frame is already requested and the later listener ran', () => {
  const { page, frames } = framed();
  const stamps: number[] = [];
  frames.onFrame(() => {
    throw new Error('presenter failed');
  });
  frames.onFrame((ms) => stamps.push(ms));
  assert.throws(() => page.frame(16), { message: 'presenter failed' });
  assert.deepEqual(stamps, [16]);
  assert.equal(page.requested, 1);
  assert.throws(() => page.frame(32), { message: 'presenter failed' });
  assert.deepEqual(stamps, [16, 32]);
});

void test('frames stop while the document is hidden or after pagehide, and start again when it is shown or restored', () => {
  const { page, frames } = framed();
  const stamps: number[] = [];
  frames.onFrame((ms) => stamps.push(ms));
  page.setVisibility('hidden');
  assert.equal(page.requested, 0);
  page.setVisibility('visible');
  assert.equal(page.requested, 1);
  page.frame(16);
  page.fire('pagehide', { persisted: true });
  assert.equal(page.requested, 0);
  page.fire('pageshow', { persisted: true });
  page.frame(500);
  assert.deepEqual(stamps, [16, 500]);
});

void test('a listener that subscribes during a frame is first called at the next frame, and one that leaves is not called again', () => {
  const { page, frames } = framed();
  const calls: string[] = [];
  let stop = () => undefined as void;
  frames.onFrame((ms) => {
    calls.push(`outer ${ms}`);
    if (ms === 16) stop = frames.onFrame((at) => calls.push(`inner ${at}`));
    if (ms === 48) stop();
  });
  page.frame(16);
  page.frame(32);
  page.frame(48);
  page.frame(64);
  assert.deepEqual(calls, [
    'outer 16',
    'outer 32',
    'inner 32',
    'outer 48',
    'outer 64',
  ]);
});

void test('disposing the scope cancels the pending frame, and neither a visibility change nor a new listener requests another', () => {
  const { page, scope, frames } = framed();
  frames.onFrame(() => undefined);
  scope.dispose();
  assert.equal(page.requested, 0);
  page.setVisibility('hidden');
  page.setVisibility('visible');
  frames.onFrame(() => undefined);
  assert.equal(page.requested, 0);
});
