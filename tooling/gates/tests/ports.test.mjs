/**
 * Tests for port-has-fake (tooling/gates/ports.mjs): every *Port interface a
 * package exports, through `export *` too, has a fake that the testkit entry
 * (packages/testkit/src/index.ts) exports: a class assignable to it, a class
 * implementing it or an interface extending it, or a function or const typed
 * as it.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { portProblems } from '../ports.mjs';
import { put, withTempDirectory } from '../../lint-rules/test-support.js';

const MANIFEST = {
  packages: {
    a: { layer: 0, deps: [] },
    testkit: { layer: 'T', deps: ['a'] },
  },
};
const PORTS = `export interface FramePort {
  frame(): number;
}
export interface InputPort<A> {
  onAction(fn: (action: A) => void): () => void;
}
export interface AudioClock extends FramePort {
  latencyS: number;
}
export interface Settings {
  volume: number;
}
`;

/** The problems for package a's ports with the given testkit files (index.ts is the entry). */
function problemsWith(fakes) {
  return withTempDirectory((dir) => {
    put(dir, 'packages/a/src/index.ts', "export * from './ports.ts';\n");
    put(dir, 'packages/a/src/ports.ts', PORTS);
    for (const [path, text] of Object.entries(fakes))
      put(dir, `packages/testkit/src/${path}`, text);
    return portProblems(dir, MANIFEST);
  });
}

void test('ports re-exported through export * with no testkit fake each fail, and a non-port interface needs none', () => {
  const problems = problemsWith({ 'index.ts': 'export {};\n' });
  assert.deepEqual(
    problems.map((line) => /exports (\w+),/.exec(line)?.[1]),
    ['FramePort', 'InputPort'],
  );
  assert.match(
    problems[0],
    /@kiln\/a exports FramePort, but @kiln\/testkit \(packages\/testkit\/src\/index\.ts\) exports no fake for it/,
  );
});

void test('a structurally matching exported class fakes a port, and a fake of an extending interface covers its base', () => {
  const problems = problemsWith({
    'index.ts':
      "export * from './fakes/frames.ts';\nexport { fakeInput } from './fakes/input.ts';\n",
    'fakes/frames.ts':
      'export class ManualFrames {\n  frame(): number {\n    return 1;\n  }\n}\n',
    'fakes/input.ts':
      "import type { InputPort } from '../../../a/src/index.ts';\n\nexport function fakeInput(): InputPort<number> {\n  return { onAction: () => () => {} };\n}\n",
  });
  assert.deepEqual(problems, []);
  const viaBase = problemsWith({
    'index.ts': "export * from './fakes/clock.ts';\n",
    'fakes/clock.ts':
      "import type { AudioClock, InputPort } from '../../../a/src/index.ts';\n\nexport class FakeClock implements AudioClock {\n  latencyS = 0;\n  frame() {\n    return 0;\n  }\n}\nexport const input: InputPort<string> = { onAction: () => () => {} };\n",
  });
  assert.deepEqual(viaBase, []);
});

void test('an unexported class with the right shape is no fake, so a port still needs one tests can import', () => {
  const problems = problemsWith({
    'index.ts': "export * from './fakes/frames.ts';\n",
    'fakes/frames.ts':
      'class HiddenFrames {\n  frame(): number {\n    return 1;\n  }\n}\nexport const made = new HiddenFrames();\n',
  });
  assert.match(
    problems.join('\n'),
    /exports FramePort, but @kiln\/testkit \(packages\/testkit\/src\/index\.ts\) exports no fake/,
  );
});

void test('a fake in a testkit module the entry does not export is no fake, and one re-exported under another name is', () => {
  const frames =
    'export class ManualFrames {\n  frame(): number {\n    return 1;\n  }\n}\n';
  const input =
    "import type { InputPort } from '../../../a/src/index.ts';\n\nexport const input: InputPort<string> = { onAction: () => () => {} };\n";
  const hidden = problemsWith({
    'index.ts':
      "import { ManualFrames } from './fakes/frames.ts';\nimport { input } from './fakes/input.ts';\n\nexport const used = [ManualFrames, input].length;\n",
    'fakes/frames.ts': frames,
    'fakes/input.ts': input,
  });
  assert.deepEqual(
    hidden.map((line) => /exports (\w+),/.exec(line)?.[1]),
    ['FramePort', 'InputPort'],
  );
  const renamed = problemsWith({
    'index.ts':
      "export { ManualFrames as Frames } from './fakes/frames.ts';\nexport * from './fakes/input.ts';\n",
    'fakes/frames.ts': frames,
    'fakes/input.ts': input,
  });
  assert.deepEqual(renamed, []);
});
