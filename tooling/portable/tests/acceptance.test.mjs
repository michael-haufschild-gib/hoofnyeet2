import test from 'node:test';
import assert from 'node:assert/strict';
import { checkHeader, auditLogs, checkNames, checkOpening } from '../flow.mjs';
import { data, fixtures } from '../runtime.mjs';

const tutorial = () => data(fixtures + '/tutorial-11.json');
const base = tutorial();
void test('The parity admission check rejects extra tuple fields, invalid summaries and gaps in the recording registry', () => {
  const input = tutorial();
  input.inputs[0].push('stray');
  assert.throws(() => checkHeader('extra', input), /input tuple/);
  const step = tutorial();
  step.checks[1].push('trailing');
  assert.throws(() => checkHeader('extra', step), /window tuple/);
  assert.throws(
    () => checkHeader('bad', { ...base, summary: null }),
    /summary/,
  );
  const logs = auditLogs().logs.map((log) => log.name);
  assert.throws(() => checkNames(logs.slice(1)), /registry/);
  assert.throws(() => checkNames([...logs, logs[0]]), /registry/);
  assert.throws(() => checkNames([...logs, 'rogue.json']), /registry/);
});

void test('an outcome drift under an unchanged header reports the recording, stale state hash and failing tick', () => {
  const altered = structuredClone(base);
  altered.checks[1][1] = '0000000000000000';
  assert.throws(
    () => checkOpening('changed', altered),
    /changed reference drift under declared R[0-9]+ at tick 120 .*0000000000000000/,
  );
});
