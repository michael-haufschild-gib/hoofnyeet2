import assert from 'node:assert/strict';
import test from 'node:test';
import { finishTime } from '../../src/ui/fury-stats';

void test('a level split reports the nearest millisecond through an hour and never drops full days', () => {
  const ticks = [
    0, 1, 2, 3, 4, 119, 120, 7199, 7200, 431999, 432000, 434545, 10368001,
  ];
  assert.deepEqual(ticks.map(finishTime), [
    '0:00.000',
    '0:00.008',
    '0:00.017',
    '0:00.025',
    '0:00.033',
    '0:00.992',
    '0:01.000',
    '0:59.992',
    '1:00.000',
    '59:59.992',
    '1:00:00.000',
    '1:00:21.208',
    '24:00:00.008',
  ]);
});
