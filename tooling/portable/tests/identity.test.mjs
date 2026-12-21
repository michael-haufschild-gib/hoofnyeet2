import test from 'node:test';
import assert from 'node:assert/strict';
import { data } from '../source.mjs';
import {
  expectedRules,
  targetRules,
  assertApproval,
  assertIdentity,
  corpus,
} from '../identity.mjs';

const authority = data('tooling/gates/approved-rules.json').games.fury.rules;
const current = data('games/fury/tests/golden/fury/tutorial-11.json').header
  .rules;
const id = { declared: current, game: 'fury', hz: 120 };
const recording = { ...id, rules: current };

void test('a release requires a positive rules value and refuses duplicate, malformed or trailing options', () => {
  assert.equal(expectedRules(['--rules', '67']), 67);
  for (const args of [
    [],
    ['--rules', '0'],
    ['--rules', '6e1'],
    ['--rules', '-3'],
    ['--rules', '63', 'foo'],
    ['--rules', '67', '--rules', '67'],
    ['--rules', '064'],
    ['--all'],
  ])
    assert.throws(() => expectedRules(args), /rules/);
});

void test('an approved future outcome cannot substitute for a source graph that still declares the old value', () => {
  assert.deepEqual(
    assertApproval(current, authority),
    authority.find((r) => r.value === current),
  );
  assert.throws(() => assertApproval(999999, authority), /approved/);
  assert.throws(
    () =>
      assertApproval(current, [
        ...authority,
        authority.find((r) => r.value === current),
      ]),
    /approved/,
  );
  assert.throws(() => assertIdentity(current + 1, id, [recording]), /declares/);
});

void test('a single stale log or foreign rate blocks parity before Luau execution', () => {
  assert.equal(assertIdentity(current, id, [recording]), 1);
  for (const delta of [
    { rules: current - 1 },
    { hz: 60 },
    { game: 'other' },
    { update: { kind: 'outcome', rules: current - 1 } },
  ])
    assert.throws(
      () =>
        assertIdentity(current, id, [recording, { ...recording, ...delta }]),
      /recording/,
    );
  assert.throws(() => assertIdentity(current, id, []), /missing/);
});

void test('the registry input digest includes every gameplay recording and drops only the independent balance report', () => {
  const { logs } = corpus();
  assert.equal(
    logs.some((row) => row.name === 'balance.json'),
    false,
  );
  assert.equal(
    logs.some((row) => row.name === 'tutorial-11.json'),
    true,
  );
  assert.equal(
    logs.filter((row) => row.digest.length === 64).length,
    logs.length,
  );
});

void test('the local default follows the reviewed tutorial header while an explicit release revision remains binding', () => {
  assert.equal(targetRules([]), current);
  assert.equal(targetRules(['--', '--rules', '1000']), 1000);
  assert.throws(() => targetRules(['--rules', '0001']), /rules/);
});
