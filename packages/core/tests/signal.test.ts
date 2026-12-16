import assert from 'node:assert/strict';
import test from 'node:test';
import { type Signal, signal } from '../src/index.ts';

void test('a signal reads its value, and tells subscribers each new value in subscription order, never the current one', () => {
  const status = signal('booting');
  const seen: string[] = [];
  status.subscribe((v) => seen.push(`a:${v}`));
  status.subscribe((v) => seen.push(`b:${v}`));
  assert.equal(status.get(), 'booting');
  status.set('running');
  status.set('running');
  status.set('paused');
  assert.deepEqual(seen, ['a:running', 'b:running', 'a:paused', 'b:paused']);
  const view: Signal<string> = status;
  assert.equal(view.get(), 'paused');
});

void test('equality decides what counts as a change: Object.is by default, or the given comparison', () => {
  const zero = signal(0);
  const hits: number[] = [];
  zero.subscribe((v) => hits.push(v));
  zero.set(-0);
  zero.set(Number.NaN);
  zero.set(Number.NaN);
  assert.equal(hits.length, 2);
  const layout = signal({ w: 1, h: 1 }, (a, b) => a.w === b.w && a.h === b.h);
  const sizes: number[] = [];
  layout.subscribe((v) => sizes.push(v.w));
  layout.set({ w: 1, h: 1 });
  layout.set({ w: 2, h: 1 });
  assert.deepEqual(sizes, [2]);
});

void test('unsubscribing takes effect at once, even for a listener later in the round that is running', () => {
  const s = signal(0);
  const seen: string[] = [];
  let stopB = () => {};
  s.subscribe((v) => {
    seen.push(`a:${v}`);
    stopB();
  });
  stopB = s.subscribe((v) => seen.push(`b:${v}`));
  s.set(1);
  s.set(2);
  assert.deepEqual(seen, ['a:1', 'a:2']);
});

void test('a listener that sets the signal again makes everyone see the newer value last; the older round stops', () => {
  const s = signal(0);
  const seen: string[] = [];
  s.subscribe((v) => {
    seen.push(`a:${v}`);
    if (v === 1) s.set(2);
  });
  s.subscribe((v) => seen.push(`b:${v}`));
  s.set(1);
  assert.deepEqual(seen, ['a:1', 'a:2', 'b:2']);
  assert.equal(s.get(), 2);
});

void test('a throwing listener does not stop the others; its error is rethrown, several as an AggregateError', () => {
  const s = signal(0);
  const seen: number[] = [];
  s.subscribe(() => {
    throw new Error('first');
  });
  s.subscribe((v) => seen.push(v));
  assert.throws(() => s.set(1), /^Error: first$/);
  s.subscribe(() => {
    throw new Error('second');
  });
  assert.throws(
    () => s.set(2),
    (error: unknown) =>
      error instanceof AggregateError && error.errors.length === 2,
  );
  assert.deepEqual(seen, [1, 2]);
  assert.equal(s.get(), 2);
});
