import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bind, cycles, pathInPlace } from '../scripts/link.mjs';
const names = new Set([
  'Fury/shared/js',
  'Server/Store',
  'Fury/kiln/Match',
  'Server/Main',
]);
void test('a CLI module keeps its exact body under explicit Studio imports', () => {
  const body = 'local J=require("../shared/js")\nreturn {a=J.new(0)}';
  const { text, deps, offset } = bind('Fury/kiln/Match', body, names);
  assert.equal(text.split('\n').slice(offset).join('\n'), body);
  assert.deepEqual(deps, ['Fury/shared/js']);
  assert.match(text, /ReplicatedStorage/);
  assert.doesNotMatch(text, /ServerScriptService/);
  assert.deepEqual(pathInPlace('Server/Store'), [
    'ServerScriptService',
    'Server',
    'Store',
  ]);
});
void test('server code can require the same sim and shared code cannot reach server scripts', () => {
  const text = bind(
    'Server/Main',
    'return require("../Fury/kiln/Match")',
    names,
  ).text;
  assert.match(text, /WaitForChild\("Match"\)/);
  for (const body of [
    'require(key)',
    'require("../../Server/Store")',
    'require("../random")',
    'require(456)',
  ]) {
    assert.throws(
      () => bind('Fury/kiln/Match', body, names),
      /nonliteral|server|missing/,
    );
  }
  assert.throws(
    () =>
      cycles(
        new Map([
          ['a', ['b']],
          ['b', ['a']],
        ]),
      ),
    /blocking require cycle/,
  );
});
