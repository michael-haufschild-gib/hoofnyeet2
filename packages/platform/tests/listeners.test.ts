import assert from 'node:assert/strict';
import test from 'node:test';
import { Listeners } from '../src/listeners.ts';

void test('Listeners calls every listener in subscription order, the same function twice when it subscribed twice', () => {
  const listeners = new Listeners<[n: number]>('test listeners');
  const calls: string[] = [];
  const twice = (n: number) => calls.push(`twice ${n}`);
  listeners.add((n) => calls.push(`first ${n}`));
  listeners.add(twice);
  listeners.add(twice);
  listeners.emit(7);
  assert.deepEqual(calls, ['first 7', 'twice 7', 'twice 7']);
  assert.equal(listeners.size, 3);
});

void test('a listener that throws stops none of the others, and its error is rethrown after the round', () => {
  const listeners = new Listeners<[]>('test listeners');
  const calls: string[] = [];
  listeners.add(() => calls.push('before'));
  listeners.add(() => {
    throw new Error('unlock failed');
  });
  listeners.add(() => calls.push('after'));
  assert.throws(() => listeners.emit(), { message: 'unlock failed' });
  assert.deepEqual(calls, ['before', 'after']);
});

void test('two listeners that throw in one round come back as one AggregateError holding both errors in order', () => {
  const listeners = new Listeners<[]>('save listeners');
  listeners.add(() => {
    throw new Error('one');
  });
  listeners.add(() => {
    throw new Error('two');
  });
  assert.throws(
    () => listeners.emit(),
    (error: unknown) =>
      error instanceof AggregateError &&
      error.message === '2 save listeners threw' &&
      error.errors.map((item: Error) => item.message).join() === 'one,two',
  );
});

void test('ending a subscription during a round keeps that listener from running later in the same round', () => {
  const listeners = new Listeners<[]>('test listeners');
  const calls: string[] = [];
  let endSecond = () => undefined as void;
  listeners.add(() => {
    calls.push('first');
    endSecond();
  });
  endSecond = listeners.add(() => calls.push('second'));
  const third = () => calls.push('third');
  let added = false;
  listeners.add(() => {
    if (added) return;
    added = true;
    listeners.add(third);
  });
  listeners.emit();
  assert.deepEqual(calls, ['first']);
  listeners.emit();
  assert.deepEqual(calls, ['first', 'first', 'third']);
  assert.equal(listeners.size, 3);
});
