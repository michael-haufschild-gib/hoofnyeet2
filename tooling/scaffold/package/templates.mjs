/**
 * The files `pnpm kiln new package` writes, as text, in the shape of the
 * packages that exist: a source-first package.json with no dependencies (a
 * layer's workspace deps live in tooling/gates/manifest.json), a src project
 * on the strict base, a tests project referencing it and the testkit, an
 * entry whose TSDoc states the purpose and layer, and the contract test.
 */

const LIB_DOM = ['ES2022', 'DOM', 'DOM.Iterable'];

/** JSON as the repository formats it. */
function json(value) {
  return `${JSON.stringify(value, null, 2)}\n`;
}

/** Every file of a new package, by path below packages/<name>/. */
export function packageFiles({ name, layer, deps, dom, purpose }) {
  const imports = deps.map((dep) => `@kiln/${dep}`).join(', ') || 'nothing';
  const page = dom ? 'It runs in the page' : 'It never touches the DOM';
  return {
    'package.json': json({
      name: `@kiln/${name}`,
      version: '0.0.0',
      private: true,
      type: 'module',
      sideEffects: false,
      exports: { '.': './src/index.ts' },
    }),
    'tsconfig.json': json({
      extends: '../../tsconfig.base.json',
      compilerOptions: {
        ...(dom ? { lib: LIB_DOM, types: ['vite/client'] } : {}),
        rootDir: '.',
        outDir: `../../node_modules/.cache/kiln-tsc/${name}`,
      },
      include: ['src'],
    }),
    'tests/tsconfig.json': json({
      extends: '../../../tsconfig.base.json',
      compilerOptions: {
        ...(dom ? { lib: LIB_DOM } : {}),
        types: ['node'],
        rootDir: '.',
        outDir: `../../../node_modules/.cache/kiln-tsc/${name}/tests`,
      },
      include: ['.'],
      references: [{ path: '..' }, { path: '../../testkit' }],
    }),
    'src/index.ts': [
      '/**',
      ` * @kiln/${name}: ${purpose}. Layer ${layer}: it may import ${imports}.`,
      ` * ${page}. The entry exports nothing yet; each export it gains gets`,
      ' * TSDoc here and a line in tests/contract.test.ts.',
      ' */',
      'export {};',
      '',
    ].join('\n'),
    'tests/contract.test.ts': [
      "import assert from 'node:assert/strict';",
      "import { readFileSync } from 'node:fs';",
      "import test from 'node:test';",
      "import { packageContractProblems } from '../../testkit/src/index.ts';",
      "import * as entry from '../src/index.ts';",
      '',
      `void test('@kiln/${name} keeps the package contract: layer ${layer} imports only, ${dom ? 'DOM types' : 'no DOM types'} and exactly the listed exports', () => {`,
      '  const problems = packageContractProblems(',
      '    readFileSync,',
      '    import.meta.dirname,',
      '    entry,',
      '    [],',
      '  );',
      '  assert.deepEqual(problems, []);',
      '});',
      '',
    ].join('\n'),
  };
}
