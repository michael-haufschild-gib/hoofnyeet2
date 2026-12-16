import assert from 'node:assert/strict';
import test from 'node:test';
import {
  type DeepReadonly,
  err,
  type Json,
  ok,
  type Result,
} from '../src/index.ts';

/** True when X and Y are the same type (not merely mutually assignable). */
type Same<X, Y> =
  (<T>() => T extends X ? 1 : 2) extends <T>() => T extends Y ? 1 : 2
    ? true
    : false;

interface Pony {
  name: string;
  legs: { hip: number[] }[];
  pair: [number, string];
  kick: (power: number) => number;
}

interface FrozenPony {
  readonly name: string;
  readonly legs: readonly { readonly hip: readonly number[] }[];
  readonly pair: readonly [number, string];
  readonly kick: (power: number) => number;
}

/** Splits text into numbers, failing as a value on the first word that is not one. */
function numbers(text: string): Result<number[], { word: string }> {
  const out: number[] = [];
  for (const word of text.split(' ')) {
    const n = Number(word);
    if (!Number.isFinite(n)) return err({ word });
    out.push(n);
  }
  return ok(out);
}

void test('DeepReadonly makes every property, array and tuple read-only all the way down and leaves functions alone', () => {
  const deep: Same<DeepReadonly<Pony>, FrozenPony> = true;
  const shallow: Same<Readonly<Pony>, FrozenPony> = false;
  assert.deepEqual([deep, shallow], [true, false]);
});

void test('Json takes plain data with absent keys and nested lists, as logs and options hold it', () => {
  const options: Json = {
    seed: 11,
    resume: { stop: 8, coins: [1, 2] },
    tutorial: undefined,
  };
  const fromWire: Json = JSON.parse('{"a":[null,true,"x",1.5]}');
  assert.deepEqual(
    [options, fromWire],
    [
      { seed: 11, resume: { stop: 8, coins: [1, 2] }, tutorial: undefined },
      { a: [null, true, 'x', 1.5] },
    ],
  );
});

void test('ok and err build the two Result shapes, and branching on ok narrows to the value or the error', () => {
  assert.deepEqual(numbers('1 2 3'), { ok: true, value: [1, 2, 3] });
  const failed = numbers('1 two 3');
  assert.deepEqual(failed, { ok: false, error: { word: 'two' } });
  const word = failed.ok ? null : failed.error.word;
  assert.equal(word, 'two');
});
