import test from 'node:test';
import assert from 'node:assert/strict';
import { chainTrace } from '../chain.mjs';
import { traceWindow, diagnoseWindow } from '../diagnostics.mjs';

void test('three concurrent POWER attacks keep their own strikes and pay one receipt each in arrival order', () => {
  const { log, hits, launches, awards } = chainTrace();
  assert.deepEqual(log.inputs.slice(-5), [
    [370, 'L'],
    [388, 'L'],
    [405, 'P'],
    [419, 'sDown'],
    [421, 'sUp'],
  ]);
  assert.deepEqual(launches, [
    [276, 'LLRR.LLR'],
    [369, 'LLRR.RR'],
    [423, 'LLRR.LL'],
  ]);
  assert.deepEqual(awards, [
    [315, 'LLRR.LLR'],
    [523, 'LLRR.LL'],
    [540, 'LLRR.RR'],
  ]);
  assert.deepEqual(hits, [
    [455, 'LLRR.LLR', 17],
    [540, 'LLRR.RR', 19],
    [590, 'LLRR.LL', 27],
    [590, 'LLRR.LL', 28],
  ]);
});

void test('reversing only the same-tick events identifies that tick and both event orders', () => {
  const { log } = chainTrace();
  const rows = traceWindow(log, 600);
  const expected = rows.find((row) => row.tick === 590).events;
  const order = expected.map((e) => e.type);
  expected.reverse();
  const failure = diagnoseWindow(log, 600, rows);
  assert.equal(failure.kind, 'events');
  assert.equal(failure.tick, 590);
  assert.equal(failure.inputIndex, 21);
  assert.deepEqual(failure.expected, order);
  assert.deepEqual(failure.actual, order.toReversed());
});
