import test from 'node:test';
import assert from 'node:assert/strict';
import { dirname, basename } from 'node:path';
import { firstDifference, report, verifyStage } from '../stage.mjs';

const files = new Map([
  ['shared/sample.luau', 'return {}'],
  ['types/sample.d.ts', 'export {};'],
  ['receipt.json', '{}'],
]);
void test('a test run reports a stale implementation, stale receipt or orphan module without repairing any staged bytes', () => {
  verifyStage({ files }, new Map(files));
  for (const [path] of files) {
    const stale = new Map(files);
    stale.set(path, 'changed');
    assert.throws(() => verifyStage({ files }, stale), /stale/);
    assert.equal(stale.get(path), 'changed');
  }
  const missing = new Map(files);
  missing.delete('types/sample.d.ts');
  assert.throws(() => verifyStage({ files }, missing), /missing/);
  const extra = new Map([...files, ['shared/obsolete.luau', 'return 0']]);
  assert.throws(() => verifyStage({ files }, extra), /stale/);
});

void test('a failed comparison leaves first-difference evidence alongside the corresponding parity receipt', () => {
  const stamp = { declared: 69 };
  assert.equal(
    dirname(firstDifference(stamp.declared)),
    dirname(report(stamp)),
  );
  assert.equal(
    basename(firstDifference(stamp.declared)),
    'first-difference-R69.json',
  );
});
