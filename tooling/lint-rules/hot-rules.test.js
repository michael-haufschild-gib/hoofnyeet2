/**
 * Tests for `kiln/hot-no-alloc`, run through oxlint itself: each allocation
 * kind is reported at its line inside a function documented `@hot`, and the
 * same code without the tag, or merely near a hot function, is left alone.
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import { diagnosticsFor, lintFixture } from './test-support.js';

/** Lines `kiln/hot-no-alloc` reports in one source file, in order. */
function reportedLines(source) {
  const diagnostics = diagnosticsFor(
    lintFixture({ 'step.ts': source }),
    'hot-no-alloc',
  );
  return diagnostics.map((diagnostic) => diagnostic.line);
}

void test('every allocation kind inside a hot function is reported at its own line', () => {
  const source = [
    '/** Advances every body one tick. @hot */',
    'export function step(bodies: Body[], out: number[]) {',
    '  const a = new Float64Array(4);',
    '  const b = { x: 1 };',
    '  const c = [1, 2];',
    '  const d = `tick ${out.length}`;',
    '  const e = [...out];',
    '  const f = bodies.map((body) => body.x);',
    '  const g = bodies.filter(isAwake);',
    '  const h = out.slice(1);',
    '  return [a, b, c, d, e, f, g, h];',
    '}',
  ].join('\n');
  assert.deepEqual(reportedLines(source), [3, 4, 5, 6, 7, 7, 8, 8, 9, 10, 11]);
});

void test('the message names the function, what it allocates and how to stop', () => {
  const source =
    '/** @hot */\nfunction pose(out: Pose) {\n  out.joints = [];\n}\n';
  const [diagnostic] = diagnosticsFor(
    lintFixture({ 'pose.ts': source }),
    'hot-no-alloc',
  );
  assert.match(
    diagnostic.message,
    /@hot function "pose" allocates an array literal/,
  );
  assert.match(diagnostic.message, /Preallocate it once in the owner/);
});

void test('the same allocations without the tag, or with a longer tag name, are not reported', () => {
  const untagged =
    '/** Advances every body. */\nfunction step(out: number[]) {\n  return [...out];\n}\n';
  const lookalike =
    '/** @hotness high */\nfunction step(out: number[]) {\n  return [...out];\n}\n';
  assert.deepEqual(reportedLines(untagged), []);
  assert.deepEqual(reportedLines(lookalike), []);
});

void test('hot methods, hot arrow constants and hot class fields are checked like functions', () => {
  const source = [
    'class World {',
    '  /** @hot */',
    '  step(dt: number) {',
    '    this.log = [dt];',
    '  }',
    '  /** @hot */',
    '  apply = (pose: Pose) => ({ pose });',
    '}',
    '/** @hot */',
    'export const sample = (out: Pose) => new Pose(out);',
  ].join('\n');
  assert.deepEqual(reportedLines(source), [4, 7, 10]);
});

void test('a closure inside a hot function is reported once, not again for what its body allocates', () => {
  const source = [
    '/** @hot */',
    'function step(bodies: Body[]) {',
    '  bodies.forEach((body) => {',
    '    body.v = { x: 0 };',
    '  });',
    '}',
  ].join('\n');
  assert.deepEqual(reportedLines(source), [3]);
});

void test('index loops, arithmetic and writes into preallocated arrays pass in a hot function', () => {
  const source = [
    '/** Integrates positions in place. @hot */',
    'export function integrate(x: Float64Array, v: Float64Array, dt: number) {',
    '  for (let i = 0; i < x.length; i += 1) x[i] += v[i] * dt;',
    '  return x;',
    '}',
  ].join('\n');
  assert.deepEqual(reportedLines(source), []);
});
